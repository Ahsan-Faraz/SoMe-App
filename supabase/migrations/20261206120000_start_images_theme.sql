-- Step 25 (client feedback 261205): both start page images set by the community admin, and a
-- default colour scheme per community (dark unless the admin picks another). Only adds: one column
-- and one function; save_community_settings is replaced with the same arguments and result.
-- save_community_start stays exactly as it is for the older build (it sets the top image only).

-- What a visitor sees until they pick light or dark themselves (their own pick always wins).
alter table public.communities
  add column color_scheme text not null default 'dark' check (color_scheme in ('dark', 'light', 'system'));

-- The start page (as save_community_start in 20261124130000_site_login.sql), plus the second image:
-- p_start.image (the top image) and p_start.about_image (the second image), each a file the admin
-- has just uploaded to {community}/start/, or null for the built-in picture; left out keeps it.
-- Returns the replaced uploaded files, for the server to delete from Storage (built-in pictures,
-- which start with '/', are never returned).
create function public.save_start_page(p_community uuid, p_start jsonb) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_title text := private.text_of(p_start, 'title');
  v_headline text := btrim(coalesce(p_start ->> 'headline', ''));
  v_about jsonb := p_start -> 'about';
  v_paragraphs text[];
  v_hero text := p_start ->> 'image';
  v_second text := p_start ->> 'about_image';
  v_old_hero text;
  v_old_second text;
  v_files text[] := '{}';
begin
  perform private.require_community_admin(p_community);
  if jsonb_typeof(p_start) is distinct from 'object'
    or jsonb_typeof(p_start -> 'headline') is distinct from 'string'
    or jsonb_typeof(v_about) is distinct from 'array'
    or (p_start ? 'title' and jsonb_typeof(p_start -> 'title') not in ('string', 'null'))
    or (p_start ? 'image' and jsonb_typeof(p_start -> 'image') not in ('string', 'null'))
    or (p_start ? 'about_image' and jsonb_typeof(p_start -> 'about_image') not in ('string', 'null'))
    or (p_start ? 'listed' and jsonb_typeof(p_start -> 'listed') is distinct from 'boolean')
    or exists (select 1 from jsonb_array_elements(v_about) as a where jsonb_typeof(a) is distinct from 'string') then
    raise exception 'start page is incomplete' using errcode = '22023';
  end if;

  select coalesce(array_agg(p order by n), '{}') into v_paragraphs
  from jsonb_array_elements_text(v_about) with ordinality as a (raw, n)
  cross join lateral (select btrim(a.raw) as p) as t
  where t.p <> '';

  if char_length(v_title) > 120 or char_length(v_headline) > 200
    or cardinality(v_paragraphs) > 10
    or coalesce((select sum(char_length(p)) from unnest(v_paragraphs) as p), 0) > 4000 then
    raise exception 'start page text is too long' using errcode = '22001';
  end if;

  -- A new image: in this community's start folder, and really uploaded. The two must differ.
  if exists (
    select 1 from (values (v_hero), (v_second)) as i (path)
    where i.path is not null and (
      i.path !~ ('^' || p_community || '/start/[0-9a-f-]{36}\.(webp|jpg)$')
      or not exists (select 1 from storage.objects where bucket_id = 'profile' and name = i.path)
    )
  ) or (v_hero is not null and v_hero = v_second) then
    raise exception 'start page image not found' using errcode = '22023';
  end if;

  select hero_path, about_path into v_old_hero, v_old_second from public.communities where id = p_community for update;

  update public.communities
  set start_title = v_title,
      headline = v_headline,
      about = v_paragraphs,
      hero_path = case when p_start ? 'image' then v_hero else hero_path end,
      about_path = case when p_start ? 'about_image' then v_second else about_path end,
      listed = coalesce((p_start ->> 'listed')::boolean, listed)
  where id = p_community;

  if p_start ? 'image' and v_old_hero is distinct from v_hero and v_old_hero like p_community || '/start/%' then
    v_files := v_files || v_old_hero;
  end if;
  if p_start ? 'about_image' and v_old_second is distinct from v_second and v_old_second like p_community || '/start/%' then
    v_files := v_files || v_old_second;
  end if;
  return v_files;
end
$$;

-- As in 20261205120000_admin_messages.sql, plus one optional key: color_scheme ('dark', 'light' or
-- 'system'). Left out, it keeps its value, so the older build's saves change nothing here.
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
    or (p_settings ? 'keep_application_images' and jsonb_typeof(p_settings -> 'keep_application_images') is distinct from 'boolean')
    or (p_settings ? 'welcome_message' and jsonb_typeof(p_settings -> 'welcome_message') is distinct from 'string')
    or (p_settings ? 'color_scheme' and coalesce(p_settings ->> 'color_scheme', '') not in ('dark', 'light', 'system')) then
    raise exception 'settings are incomplete' using errcode = '22023';
  end if;
  if char_length(btrim(p_settings ->> 'welcome_message')) > 4000 then
    raise exception 'welcome_message is at most 4000 characters' using errcode = '22023';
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
      welcome_message = case when p_settings ? 'welcome_message' then nullif(btrim(p_settings ->> 'welcome_message'), '') else welcome_message end,
      color_scheme = coalesce(p_settings ->> 'color_scheme', color_scheme),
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

revoke execute on function public.save_start_page(uuid, jsonb) from public, anon;
grant execute on function public.save_start_page(uuid, jsonb) to authenticated;
