begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

-- Fixtures: an own test site, so no dev data is touched.
create temp table ids as select
  'test31'::text as site,
  'a3100000-0000-4000-8000-00000000000a'::uuid as anna, -- community admin, makes the groups
  'a3100000-0000-4000-8000-00000000000b'::uuid as bert, -- approved member
  'a3100000-0000-4000-8000-00000000000c'::uuid as carl; -- still applying
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version)
select site, 'test-list-31', 'Test List 31', '', 'test' from ids;
create function pg_temp.c() returns uuid language sql as $$
  select id from public.communities where site = 'test31' and slug = 'test-list-31'
$$;
create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.g(p_name text) returns uuid language sql security definer as $$
  select id from public.chats where community_id = pg_temp.c() and kind = 'group' and name = p_name
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '31@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(), 'username', 'Test ' || u.name, 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values (ids.anna, 'anna'), (ids.bert, 'bert'), (ids.carl, 'carl')) as u (id, name);
update public.members set state = 'approved', role = 'admin' where user_id = (select anna from ids);
update public.members set state = 'approved' where user_id = (select bert from ids);

set local role authenticated;
select pg_temp.as_user(anna) from ids;
select public.save_group(pg_temp.c(), null, '{"name": "Beta listed", "listed": true}');
select public.save_group(pg_temp.c(), null, '{"name": "Alpha listed", "listed": true}');
select public.save_group(pg_temp.c(), null, '{"name": "Plain"}');
select public.save_group(pg_temp.c(), null, '{"name": "Hidden", "listed": true, "visible_in_search": false}');

reset role;
select is((select listed from public.chats where id = pg_temp.g('Plain')), false, 'a new group is not listed unless asked');

set local role authenticated;
select pg_temp.as_user(bert) from ids;
select is(
  (select string_agg(name, ',') from public.listed_groups(pg_temp.c())),
  'Alpha listed,Beta listed',
  'a member sees the listed groups in name order; not the plain one, not a hidden one'
);

select pg_temp.as_user(anna) from ids;
select is((select count(*)::integer from public.listed_groups(pg_temp.c())), 0, 'groups you are in are not listed');

-- The older build saves without the key: the setting is kept.
select public.save_group(pg_temp.c(), pg_temp.g('Beta listed'), '{"name": "Beta listed"}');
reset role;
select is((select listed from public.chats where id = pg_temp.g('Beta listed')), true, 'a save without listed keeps it');

set local role authenticated;
select pg_temp.as_user(anna) from ids;
select public.save_group(pg_temp.c(), pg_temp.g('Beta listed'), '{"name": "Beta listed", "listed": false}');
select pg_temp.as_user(bert) from ids;
select is((select string_agg(name, ',') from public.listed_groups(pg_temp.c())), 'Alpha listed', 'unticked, it leaves the list');

select pg_temp.as_user(carl) from ids;
select is((select count(*)::integer from public.listed_groups(pg_temp.c())), 0, 'someone still applying sees none');

select pg_temp.as_user(bert) from ids;
select is((select count(*)::integer from public.listed_groups(pg_temp.c(), 1)), 1, 'the limit is kept');

set local role anon;
select throws_ok($$ select * from public.listed_groups(pg_temp.c()) $$, '42501', null, 'anon cannot call it');

select * from finish();
rollback;
