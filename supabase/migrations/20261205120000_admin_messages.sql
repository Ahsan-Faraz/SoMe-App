-- Step 24 (client feedback 261204, group 3 and 4): an email to an applicant when the admin writes to
-- them, a welcome message on approval, and /terms kept for WordPress. Only adds: one column, one
-- table, three functions, and functions replaced with the same arguments and results
-- (save_community_settings, reserved_slug) or rewritten in place (decide_application,
-- submit_application, send_application), so the older build keeps working.

-- The community's welcome message (null = none): posted in the new member's chat with the admin who
-- approved them, as that admin, so they can answer. With direct join nobody approves: No-reply posts it.
alter table public.communities
  add column welcome_message text check (char_length(welcome_message) <= 4000);

-- When an applicant was last emailed about an admin's message: at most one email per applicant per
-- 3 hours, however many messages the admins write. Server only.
create table private.applicant_notices (
  community_id uuid not null,
  user_id uuid not null,
  sent_at timestamptz not null default now(),
  primary key (community_id, user_id),
  foreign key (community_id, user_id) references public.members on delete cascade
);
revoke all on private.applicant_notices from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Welcome message

-- Posts the community's welcome message to a member who was just approved: from p_admin in their DM
-- (made when missing), or from No-reply when p_admin is null (direct join). Nothing when there is no
-- message or the two have blocked each other. Called inside the approval, so it is one transaction.
create function private.welcome_dm(p_community uuid, p_admin uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_body text;
  v_chat uuid;
  v_seq bigint;
  v_at timestamptz := now();
begin
  select btrim(welcome_message) into v_body from public.communities where id = p_community;
  if v_body is null or v_body = '' or p_admin = p_user then
    return;
  end if;
  if p_admin is null then
    perform private.system_dm(p_community, p_user, v_body);
    return;
  end if;
  if private.blocked_pair(p_community, p_admin, p_user) then
    return;
  end if;

  insert into public.chats (community_id, kind, dm_user_a, dm_user_b, created_by)
  values (p_community, 'dm', least(p_admin, p_user), greatest(p_admin, p_user), p_admin)
  on conflict (community_id, dm_user_a, dm_user_b) where kind = 'dm' do nothing
  returning id into v_chat;
  if v_chat is null then
    select id into v_chat from public.chats
    where community_id = p_community and kind = 'dm' and dm_user_a = least(p_admin, p_user) and dm_user_b = greatest(p_admin, p_user)
    for update;
  else
    insert into public.chat_members (chat_id, community_id, user_id) values (v_chat, p_community, p_admin), (v_chat, p_community, p_user);
  end if;

  update public.chats
  set last_seq = last_seq + 1, last_message_at = v_at, last_message_preview = left(regexp_replace(v_body, '\s+', ' ', 'g'), 160)
  where id = v_chat
  returning last_seq into v_seq;
  insert into public.messages (chat_id, seq, community_id, author_id, body, created_at)
  values (v_chat, v_seq, p_community, p_admin, v_body, v_at);
  -- The admin's own message is read.
  update public.chat_members set last_read_seq = v_seq where chat_id = v_chat and user_id = p_admin;
  perform realtime.send(private.message_json(v_chat, v_seq), 'message', 'chat:' || v_chat, true);
end
$$;

-- Each approval of a community application posts it. The one line is extended in place, so the rest
-- of each function stays exactly as it is (decide_application: 20261021120000_groups.sql with the
-- swaps of 20261110130000_logins.sql and 20261117120000_feedback_261115.sql; submit_application:
-- 20261103120000_feedback_261102.sql; send_application: 20261204120000_application_screen.sql).
do $$
declare
  v_decide constant text := 'select l.email into v_email from public.logins l where l.user_id = v_app.user_id;';
  v_direct constant text := 'update public.members set state = ''approved'' where community_id = p_community and user_id = v_member.user_id;';
  v_def text;
  v_count integer := 0;
begin
  for v_def in
    select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'decide_application' and strpos(p.prosrc, v_decide) > 0
  loop
    execute replace(v_def, v_decide, v_decide || E'\n    perform private.welcome_dm(v_app.community_id, (select auth.uid()), v_app.user_id);');
    v_count := v_count + 1;
  end loop;
  for v_def in
    select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('submit_application', 'send_application') and strpos(p.prosrc, v_direct) > 0
  loop
    execute replace(v_def, v_direct, v_direct || E'\n    perform private.welcome_dm(p_community, null, v_member.user_id);');
    v_count := v_count + 1;
  end loop;
  if v_count <> 3 then
    raise exception 'expected to rewrite decide_application, submit_application and send_application, rewrote % functions', v_count;
  end if;
end
$$;

-- ---------------------------------------------------------------------------------------------
-- Email to an applicant

-- Called by the server right after a community admin sent a message in a DM. When the other person
-- is still applying (profile or applied) and had no such email in the last 3 hours, records it and
-- returns {email, username} for the server to send; otherwise null. Only the admin who just wrote
-- there (in the last 10 minutes) gets an answer, so nobody can use it to look up addresses.
create function public.applicant_notice(p_community uuid, p_chat uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_user uuid;
  v_username text;
  v_email text;
begin
  if not private.is_community_admin(p_community) then
    return null;
  end if;
  select o.user_id, o.username into v_user, v_username
  from public.chats c
  join public.members o
    on o.community_id = c.community_id
    and o.user_id = case when c.dm_user_a = v_me then c.dm_user_b else c.dm_user_a end
  where c.id = p_chat and c.community_id = p_community and c.kind = 'dm' and v_me in (c.dm_user_a, c.dm_user_b)
    and o.state in ('profile', 'applied') and not o.is_system;
  -- The newest few posts only (the (chat_id, seq) key read backwards), never the whole history.
  if v_user is null or not exists (
    select 1 from (
      select m.author_id, m.created_at from public.messages m where m.chat_id = p_chat order by m.seq desc limit 5
    ) as last
    where last.author_id = v_me and last.created_at > now() - interval '10 minutes'
  ) then
    return null;
  end if;

  insert into private.applicant_notices (community_id, user_id) values (p_community, v_user)
  on conflict (community_id, user_id) do update set sent_at = now()
  where private.applicant_notices.sent_at < now() - interval '3 hours';
  if not found then
    return null;
  end if;
  select l.email into v_email from public.logins l where l.user_id = v_user;
  return case when v_email is null then null else jsonb_build_object('email', v_email, 'username', v_username) end;
end
$$;

-- ---------------------------------------------------------------------------------------------
-- Community settings

-- As in 20261204120000_application_screen.sql, plus one optional key: welcome_message (a string of
-- at most 4000 characters; '' = none). Left out, it keeps its value, so the older build's saves
-- change nothing here.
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
    or (p_settings ? 'welcome_message' and jsonb_typeof(p_settings -> 'welcome_message') is distinct from 'string') then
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

-- /terms is a WordPress page on the main domains now (client feedback 261204). Same arguments and result.
create or replace function private.reserved_slug(p_slug text) returns boolean
language sql immutable set search_path = '' as $$
  select p_slug in (
    'auth', 'api', 'platform', 'login', 'join', 'communities', 'open',
    'wp-admin', 'wp-content', 'wp-includes', 'wp-json', 'home', 'pricing', 'about', 'contact', 'cookies', 'get-started', 'terms'
  )
$$;

-- ---------------------------------------------------------------------------------------------
-- Grants

revoke execute on function private.welcome_dm(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.applicant_notice(uuid, uuid) from public, anon;
grant execute on function public.applicant_notice(uuid, uuid) to authenticated;
