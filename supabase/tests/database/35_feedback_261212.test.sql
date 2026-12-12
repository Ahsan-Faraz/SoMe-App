begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

-- Client feedback 261212: the chat list in pages with a search (chat_list_page), profiles by latest
-- activity (search_profiles_active), and "Looking for" as a required basic field.

-- Fixtures: an own test site, so no dev data is touched.
create temp table ids as select
  'test35'::text as site,
  'a3500000-0000-4000-8000-00000000000a'::uuid as anna, -- community admin
  'a3500000-0000-4000-8000-00000000000b'::uuid as bert, -- approved, active yesterday
  'a3500000-0000-4000-8000-00000000000c'::uuid as carl, -- approved, active an hour ago
  'a3500000-0000-4000-8000-00000000000d'::uuid as dora; -- approved, never logged in
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version)
select site, 'test-35', 'Test 35', '', 'test' from ids;
create function pg_temp.c() returns uuid language sql as $$
  select id from public.communities where site = 'test35' and slug = 'test-35'
$$;
create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '35@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(), 'username', 'Test ' || u.name, 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values (ids.anna, 'anna'), (ids.bert, 'bert'), (ids.carl, 'carl'), (ids.dora, 'dora')) as u (id, name);
update public.members set state = 'approved', role = 'admin' where user_id = (select anna from ids);
update public.members set state = 'approved', visible_in_search = true where user_id in (select bert from ids union all select carl from ids union all select dora from ids);

-- Last activity is stamped with now() by a trigger: set it by hand for the test (rolled back).
alter table public.members disable trigger members_stamp_last_login;
update public.members set last_login_at = now() - interval '1 day' where user_id = (select bert from ids);
update public.members set last_login_at = now() - interval '1 hour' where user_id = (select carl from ids);
update public.members set last_login_at = null where user_id = (select dora from ids);
alter table public.members enable trigger members_stamp_last_login;

-- 1. The chat list in pages ------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user(anna) from ids;
select public.save_group(pg_temp.c(), null, '{"name": "Alpha"}');
select public.save_group(pg_temp.c(), null, '{"name": "Beta"}');
select public.save_group(pg_temp.c(), null, '{"name": "Gamma"}');

select is(
  (select count(*)::integer from public.chat_list_page(pg_temp.c(), 50)),
  3,
  'the first page has every group you are in'
);
select is(
  (select count(distinct chat_id)::integer from (
    select chat_id from public.chat_list_page(pg_temp.c(), 2, 0)
    union all
    select chat_id from public.chat_list_page(pg_temp.c(), 2, 2)
  ) as pages),
  3,
  'two pages of 2 give all 3 chats, none twice'
);
select is(
  (select count(*)::integer from public.chat_list_page(pg_temp.c(), 2, 2)),
  1,
  'the second page has the rest'
);
select is(
  (select string_agg(name, ',') from public.chat_list_page(pg_temp.c(), 50, 0, 'ET')),
  'Beta',
  'the search finds a chat by part of its name, any case, past the loaded page'
);
select is(
  (select count(*)::integer from public.chat_list_page(pg_temp.c(), 50, 0, '%')),
  0,
  'a % in the search is a plain character'
);
select is(
  (select array_agg(chat_id order by chat_id) from public.chat_list(pg_temp.c(), 50)),
  (select array_agg(chat_id order by chat_id) from public.chat_list_page(pg_temp.c(), 50)),
  'chat_list (the older build) lists the same chats'
);

select pg_temp.as_user(bert) from ids;
select is((select count(*)::integer from public.chat_list_page(pg_temp.c(), 50)), 0, 'a member sees only chats they are in');
reset role;
select is((select count(*)::integer from public.chat_list_page(pg_temp.c(), 50)), 0, 'no login, no chats');

-- 2. Profiles by latest activity -----------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user(anna) from ids;
select is(
  (select array_agg(username order by ord) from public.search_profiles_active(pg_temp.c(), 30) with ordinality as r (user_id, username, status_id, country_id, district_id, place, ages, score, looking_for, photo_thumb, photo_taken_in_app, stars, answers, active_at, ord)),
  array['Test carl', 'Test bert', 'Test dora'],
  'newest activity first; never logged in last'
);
select is(
  (select array_agg(r.username) from ids, lateral (
    select p.active_at, p.user_id from public.search_profiles_active(pg_temp.c(), 1) as p
  ) as first, lateral public.search_profiles_active(pg_temp.c(), 30, first.active_at, first.user_id) as r),
  array['Test bert', 'Test dora'],
  'the next page starts after the last card'
);

-- 3. Looking for as a required basic field -------------------------------------------------------
select public.save_required_builtins(pg_temp.c(), array['lookingFor']);
reset role;
select is((select required_builtins from public.communities where id = pg_temp.c()), array['lookingFor'], 'the admin can make Looking for required');

insert into public.community_options (community_id, list, label, position)
values (pg_temp.c(), 'status', '{"en": "Solo"}', 0);
update public.members m set status_id = (select o.id from public.community_options o where o.community_id = m.community_id and o.list = 'status')
where user_id = (select dora from ids);
update public.communities set show_looking_for = true where id = pg_temp.c();
select is(private.required_filled(pg_temp.c(), (select dora from ids)), false, 'Looking for required and empty: the application cannot be sent');
update public.members set looking_for = array[status_id] where user_id = (select dora from ids);
select is(private.required_filled(pg_temp.c(), (select dora from ids)), true, 'Looking for filled: it can');
update public.members set looking_for = '{}' where user_id = (select dora from ids);
update public.communities set show_looking_for = false where id = pg_temp.c();
select is(private.required_filled(pg_temp.c(), (select dora from ids)), true, 'a required Looking for the community does not show does not count');

select * from finish();
rollback;
