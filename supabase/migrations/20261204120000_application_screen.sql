-- Client feedback 4 Dec 2026 (group 2): the community application screen.
-- Four admin texts (text 1 is application_text), one per part of the screen. What the applicant
-- types and photographs is kept as a draft while they make their profile; "Save profile" sends the
-- application once both are complete, so there is no Apply button. After sending, the text, the
-- names and the photos stay editable until an admin decides.
-- Only adds: three columns, one table, helpers and functions. save_community_settings takes one
-- more optional key. submit_application and my_application stay as they are for the older build.

alter table public.communities
  add column application_text_2 text check (char_length(application_text_2) <= 4000),
  add column application_text_3 text check (char_length(application_text_3) <= 4000),
  add column application_text_4 text check (char_length(application_text_4) <= 4000);

-- One draft per applicant, until the application is sent. Read and written only through the
-- functions below, so clients have no grants on it.
create table public.application_drafts (
  community_id uuid not null,
  user_id uuid not null,
  photo_id uuid,
  id_photo_id uuid,
  message text check (char_length(message) between 1 and 4000),
  real_name_1 text check (char_length(real_name_1) between 1 and 80 and real_name_1 = btrim(real_name_1)),
  real_name_2 text check (char_length(real_name_2) between 1 and 80 and real_name_2 = btrim(real_name_2)),
  updated_at timestamptz not null default now(),
  primary key (community_id, user_id),
  foreign key (community_id, user_id) references public.members on delete cascade,
  foreign key (community_id, photo_id) references public.photos (community_id, id) on delete set null (photo_id),
  foreign key (community_id, id_photo_id) references public.photos (community_id, id) on delete set null (id_photo_id)
);
-- Deleting a photo looks up the drafts that point at it.
create index application_drafts_photo on public.application_drafts (community_id, photo_id) where photo_id is not null;
create index application_drafts_id_photo on public.application_drafts (community_id, id_photo_id) where id_photo_id is not null;

alter table public.application_drafts enable row level security;
revoke all on public.application_drafts from anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Helpers

-- A photo's row goes; its Storage paths (image and thumbnail) are returned for the server to delete.
create function private.drop_photo(p_photo uuid) returns text[]
language sql security definer set search_path = '' as $$
  with gone as (delete from public.photos where id = p_photo returning path, thumb_path)
  select coalesce(array_agg(x.path), '{}')
  from gone cross join lateral (values (gone.path), (gone.thumb_path)) as x (path)
$$;

-- Has the application everything the community asks for? The same rules as submit_application:
-- with direct join nobody reviews it, so no images are asked for.
create function private.application_parts_ok(p_community public.communities, p_message text, p_photo uuid, p_id_photo uuid, p_name_1 text)
returns boolean
language sql immutable set search_path = '' as $$
  select (p_community.direct_join or not p_community.require_app_image or p_photo is not null)
    and (p_community.direct_join or not p_community.require_identity or p_id_photo is not null)
    and (not p_community.require_app_text or p_message is not null)
    and (not p_community.require_app_names or p_name_1 is not null)
$$;

-- ---------------------------------------------------------------------------------------------
-- Applicant

-- The application screen: before sending, the draft; after, the latest community application.
-- Null when the caller has no account here, or nothing saved yet.
create function public.application_screen(p_community uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when m.state = 'profile' then (
      select jsonb_build_object(
        'sent', false, 'message', d.message, 'real_name_1', d.real_name_1, 'real_name_2', d.real_name_2,
        'photo', private.photo_json(p), 'id_photo', private.photo_json(ip)
      )
      from public.application_drafts d
      left join public.photos p on p.id = d.photo_id
      left join public.photos ip on ip.id = d.id_photo_id
      where d.community_id = m.community_id and d.user_id = m.user_id
    ) else (
      select jsonb_build_object(
        'sent', true, 'status', a.status, 'message', a.message, 'real_name_1', a.real_name_1, 'real_name_2', a.real_name_2,
        'photo', private.photo_json(p), 'id_photo', private.photo_json(ip)
      )
      from public.applications a
      left join public.photos p on p.id = a.photo_id
      left join public.photos ip on ip.id = a.id_photo_id
      where a.community_id = m.community_id and a.user_id = m.user_id and a.chat_id is null
      order by a.created_at desc
      limit 1
    ) end
  from public.members m
  where m.community_id = p_community and m.user_id = (select auth.uid()) and not m.is_system
$$;

-- Save the application's parts: the draft before sending, the open application after (it must stay
-- complete then: an admin may be reading it). p_application: message?, real_name_1?, real_name_2?
-- (strings), photo? and id_photo? ({path, thumb_path, width, height, taken_in_app} = a new upload
-- in your own folder, null = remove). A key left out keeps its value. Returns {files}: the replaced
-- photos' Storage paths, for the server to delete.
-- Errors: 22023 bad input, 23502 a sent application would miss a part, 23514 a text too long,
-- P0002 no open application, 42501 already a member (or no account here).
create function public.save_application(p_community uuid, p_application jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.members := private.own_member_for_update(p_community);
  v_community public.communities;
  v_app uuid;
  v_message text;
  v_name_1 text;
  v_name_2 text;
  v_photo uuid;
  v_id_photo uuid;
  v_old_photo uuid;
  v_old_id_photo uuid;
  v_files text[] := '{}';
begin
  if jsonb_typeof(p_application) is distinct from 'object'
    or (p_application ? 'photo' and jsonb_typeof(p_application -> 'photo') not in ('object', 'null'))
    or (p_application ? 'id_photo' and jsonb_typeof(p_application -> 'id_photo') not in ('object', 'null'))
    or (p_application ? 'message' and jsonb_typeof(p_application -> 'message') <> 'string')
    or (p_application ? 'real_name_1' and jsonb_typeof(p_application -> 'real_name_1') <> 'string')
    or (p_application ? 'real_name_2' and jsonb_typeof(p_application -> 'real_name_2') <> 'string') then
    raise exception 'application is not valid' using errcode = '22023';
  end if;
  select * into v_community from public.communities where id = p_community;

  if v_member.state = 'profile' then
    insert into public.application_drafts (community_id, user_id) values (p_community, v_member.user_id) on conflict do nothing;
    select d.message, d.real_name_1, d.real_name_2, d.photo_id, d.id_photo_id
    into v_message, v_name_1, v_name_2, v_photo, v_id_photo
    from public.application_drafts d
    where d.community_id = p_community and d.user_id = v_member.user_id
    for update;
  elsif v_member.state = 'applied' then
    select a.id, a.message, a.real_name_1, a.real_name_2, a.photo_id, a.id_photo_id
    into v_app, v_message, v_name_1, v_name_2, v_photo, v_id_photo
    from public.applications a
    where a.community_id = p_community and a.user_id = v_member.user_id and a.chat_id is null and a.status in ('pending', 'later')
    for update;
    if v_app is null then
      raise exception 'no open application' using errcode = 'P0002';
    end if;
  else
    raise exception 'you are a member already' using errcode = '42501';
  end if;

  v_old_photo := v_photo;
  v_old_id_photo := v_id_photo;
  if p_application ? 'message' then v_message := private.text_of(p_application, 'message'); end if;
  if p_application ? 'real_name_1' then v_name_1 := private.text_of(p_application, 'real_name_1'); end if;
  if p_application ? 'real_name_2' then v_name_2 := private.text_of(p_application, 'real_name_2'); end if;
  -- Direct join keeps no images (nobody reviews them), as submit_application.
  if not v_community.direct_join and p_application ? 'photo' then
    v_photo := case when jsonb_typeof(p_application -> 'photo') = 'object'
      then private.insert_photo(p_community, p_application -> 'photo', 'private', 'application') end;
  end if;
  if not v_community.direct_join and p_application ? 'id_photo' then
    v_id_photo := case when jsonb_typeof(p_application -> 'id_photo') = 'object'
      then private.insert_photo(p_community, p_application -> 'id_photo', 'private', 'identity') end;
  end if;

  if v_app is null then
    update public.application_drafts
    set message = v_message, real_name_1 = v_name_1, real_name_2 = v_name_2, photo_id = v_photo, id_photo_id = v_id_photo, updated_at = now()
    where community_id = p_community and user_id = v_member.user_id;
  else
    if not private.application_parts_ok(v_community, v_message, v_photo, v_id_photo, v_name_1) then
      raise exception 'the application misses something the community asks for' using errcode = '23502';
    end if;
    update public.applications
    set message = v_message, real_name_1 = v_name_1, real_name_2 = v_name_2, photo_id = v_photo, id_photo_id = v_id_photo
    where id = v_app;
  end if;

  if v_old_photo is not null and v_old_photo is distinct from v_photo then
    v_files := v_files || private.drop_photo(v_old_photo);
  end if;
  if v_old_id_photo is not null and v_old_id_photo is distinct from v_id_photo then
    v_files := v_files || private.drop_photo(v_old_id_photo);
  end if;
  return jsonb_build_object('files', to_jsonb(v_files));
end
$$;

-- After "Save profile": send the draft as the application when the profile's required fields and
-- every part the community asks for are there; the member becomes 'applied' (or 'approved' with
-- direct join, as submit_application). Called on every save while applying, so an incomplete
-- application is an answer, not an error. Returns {sent, state, profile_complete,
-- application_complete, files} (files: a direct-join draft's photos, which are not kept).
create function public.send_application(p_community uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member public.members := private.own_member_for_update(p_community);
  v_community public.communities;
  v_draft public.application_drafts;
  v_profile boolean := private.required_filled(p_community, v_member.user_id);
  v_parts boolean;
  v_files text[] := '{}';
begin
  if v_member.state <> 'profile' then
    return jsonb_build_object('sent', false, 'state', v_member.state, 'profile_complete', v_profile, 'application_complete', true, 'files', '[]'::jsonb);
  end if;
  select * into v_community from public.communities where id = p_community;
  -- No draft yet is fine when the community asks for nothing: every part is then null.
  select * into v_draft from public.application_drafts where community_id = p_community and user_id = v_member.user_id for update;
  v_parts := private.application_parts_ok(v_community, v_draft.message, v_draft.photo_id, v_draft.id_photo_id, v_draft.real_name_1);
  if not (v_profile and v_parts) then
    return jsonb_build_object('sent', false, 'state', 'profile', 'profile_complete', v_profile, 'application_complete', v_parts, 'files', '[]'::jsonb);
  end if;

  insert into public.applications (community_id, user_id, photo_id, id_photo_id, message, real_name_1, real_name_2, status, decided_at)
  values (
    p_community, v_member.user_id,
    case when not v_community.direct_join then v_draft.photo_id end,
    case when not v_community.direct_join then v_draft.id_photo_id end,
    v_draft.message, v_draft.real_name_1, v_draft.real_name_2,
    case when v_community.direct_join then 'approved' else 'pending' end,
    case when v_community.direct_join then now() end
  );
  delete from public.application_drafts where community_id = p_community and user_id = v_member.user_id;

  if v_community.direct_join then
    v_files := private.drop_photo(v_draft.photo_id) || private.drop_photo(v_draft.id_photo_id);
    update public.members set state = 'approved' where community_id = p_community and user_id = v_member.user_id;
    insert into public.admin_records (scope_id, community_id, user_id, real_name_1, real_name_2)
    values (p_community, p_community, v_member.user_id, v_draft.real_name_1, v_draft.real_name_2)
    on conflict (scope_id, user_id) do update
    set real_name_1 = coalesce(public.admin_records.real_name_1, excluded.real_name_1),
        real_name_2 = coalesce(public.admin_records.real_name_2, excluded.real_name_2),
        updated_at = now();
  else
    update public.members set state = 'applied' where community_id = p_community and user_id = v_member.user_id;
  end if;
  return jsonb_build_object(
    'sent', true, 'state', case when v_community.direct_join then 'approved' else 'applied' end,
    'profile_complete', true, 'application_complete', true, 'files', to_jsonb(v_files)
  );
end
$$;

-- ---------------------------------------------------------------------------------------------
-- Community settings

-- As in 20261117120000_feedback_261115.sql, plus one optional key: application_texts, the texts 2-4
-- of the application screen (3 strings of at most 4000 characters; '' = none). Left out, they keep
-- their values, so the older build's saves change nothing here.
create or replace function public.save_community_settings(p_community uuid, p_settings jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_labels jsonb := p_settings -> 'state_labels';
  v_texts jsonb := p_settings -> 'application_texts';
begin
  perform private.require_community_admin(p_community);
  if jsonb_typeof(p_settings) is distinct from 'object'
    or jsonb_typeof(p_settings -> 'application_text') is distinct from 'string'
    or jsonb_typeof(p_settings -> 'require_app_image') is distinct from 'boolean'
    or jsonb_typeof(p_settings -> 'require_app_text') is distinct from 'boolean'
    or jsonb_typeof(p_settings -> 'require_app_names') is distinct from 'boolean'
    or jsonb_typeof(p_settings -> 'direct_join') is distinct from 'boolean'
    or (p_settings ? 'require_age_18' and jsonb_typeof(p_settings -> 'require_age_18') is distinct from 'boolean')
    or (p_settings ? 'keep_application_images' and jsonb_typeof(p_settings -> 'keep_application_images') is distinct from 'boolean') then
    raise exception 'settings are incomplete' using errcode = '22023';
  end if;
  if v_labels is not null and (
    jsonb_typeof(v_labels) is distinct from 'array' or jsonb_array_length(v_labels) <> 3
    or exists (select 1 from jsonb_array_elements(v_labels) as l where jsonb_typeof(l) is distinct from 'string' or char_length(btrim(l #>> '{}')) > 40)
  ) then
    raise exception 'state_labels is 3 texts of at most 40 characters' using errcode = '22023';
  end if;
  if v_texts is not null and (
    jsonb_typeof(v_texts) is distinct from 'array' or jsonb_array_length(v_texts) <> 3
    or exists (select 1 from jsonb_array_elements(v_texts) as x where jsonb_typeof(x) is distinct from 'string' or char_length(btrim(x #>> '{}')) > 4000)
  ) then
    raise exception 'application_texts is 3 texts of at most 4000 characters' using errcode = '22023';
  end if;
  update public.communities
  set application_text = private.text_of(p_settings, 'application_text'),
      application_text_2 = case when v_texts is null then application_text_2 else nullif(btrim(v_texts ->> 0), '') end,
      application_text_3 = case when v_texts is null then application_text_3 else nullif(btrim(v_texts ->> 1), '') end,
      application_text_4 = case when v_texts is null then application_text_4 else nullif(btrim(v_texts ->> 2), '') end,
      require_app_image = (p_settings ->> 'require_app_image')::boolean,
      require_app_text = (p_settings ->> 'require_app_text')::boolean,
      require_app_names = (p_settings ->> 'require_app_names')::boolean,
      direct_join = (p_settings ->> 'direct_join')::boolean,
      require_age_18 = coalesce((p_settings ->> 'require_age_18')::boolean, require_age_18),
      keep_application_images = coalesce((p_settings ->> 'keep_application_images')::boolean, keep_application_images),
      state_label_1 = case when v_labels is null then state_label_1 else nullif(btrim(v_labels ->> 0), '') end,
      state_label_2 = case when v_labels is null then state_label_2 else nullif(btrim(v_labels ->> 1), '') end,
      state_label_3 = case when v_labels is null then state_label_3 else nullif(btrim(v_labels ->> 2), '') end
  where id = p_community;
end
$$;

-- ---------------------------------------------------------------------------------------------
-- Grants

revoke execute on function private.drop_photo(uuid),
  private.application_parts_ok(public.communities, text, uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.application_screen(uuid), public.save_application(uuid, jsonb), public.send_application(uuid) from public, anon;
grant execute on function public.application_screen(uuid), public.save_application(uuid, jsonb), public.send_application(uuid) to authenticated;
