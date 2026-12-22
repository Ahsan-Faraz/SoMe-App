begin;
create extension if not exists pgtap with schema extensions;

select plan(23);

-- Client feedback 261219: the profile filters Last activity, They liked, I liked and Match.

-- Fixtures: an own test site, so no dev data is touched.
create temp table ids as select
  'test38'::text as site,
  'a3800000-0000-4000-8000-00000000000a'::uuid as anna, -- the viewer
  'a3800000-0000-4000-8000-00000000000b'::uuid as bert, -- match, active 2 minutes ago
  'a3800000-0000-4000-8000-00000000000c'::uuid as carl, -- likes Anna, active 2 hours ago
  'a3800000-0000-4000-8000-00000000000d'::uuid as dora, -- liked by Anna, active 2 days ago
  'a3800000-0000-4000-8000-00000000000e'::uuid as emil; -- no likes, never logged in
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version)
select site, 'test-38', 'Test 38', '', 'test' from ids;
create function pg_temp.c() returns uuid language sql as $$
  select id from public.communities where site = 'test38' and slug = 'test-38'
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '38@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(), 'username', u.name || '38', 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values (ids.anna, 'anna'), (ids.bert, 'bert'), (ids.carl, 'carl'), (ids.dora, 'dora'), (ids.emil, 'emil')) as u (id, name);
update public.members set state = 'approved', visible_in_search = true where community_id = pg_temp.c();

-- Last activity is stamped with now() by a trigger: set it by hand for the test (rolled back).
alter table public.members disable trigger members_stamp_last_login;
update public.members m set last_login_at = case m.user_id
  when ids.bert then now() - interval '2 minutes'
  when ids.carl then now() - interval '2 hours'
  when ids.dora then now() - interval '2 days'
end
from ids where m.community_id = pg_temp.c();
alter table public.members enable trigger members_stamp_last_login;

insert into public.profile_likes (community_id, user_id, liked_user_id)
select pg_temp.c(), l.a, l.b from ids cross join lateral (values
  (ids.anna, ids.bert), (ids.bert, ids.anna), (ids.carl, ids.anna), (ids.anna, ids.dora),
  (ids.emil, ids.carl) -- between others: never counts for Anna
) as l (a, b);

-- Saves the filter as Anna and names whom the search finds.
create function pg_temp.found(p_filter jsonb) returns text language plpgsql as $$
begin
  perform public.save_search_filter(pg_temp.c(), p_filter);
  return (select coalesce(string_agg(left(username, 4), ',' order by username), '') from public.search_profiles_active(pg_temp.c(), 30));
end
$$;

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', anna, 'role', 'authenticated')::text, true) from ids;

select is(pg_temp.found('{}'), 'bert,carl,dora,emil', 'nothing set: everyone');
select is(pg_temp.found('{"active_within": 5}'), 'bert', 'active in the last 5 minutes');
select is(pg_temp.found('{"active_within": 1440}'), 'bert,carl', 'active in the last day');
select is(pg_temp.found('{"active_within": 10080}'), 'bert,carl,dora', 'active in the last week; never logged in is left out');
select is(pg_temp.found('{"liked_me": true}'), 'bert,carl', 'they liked: yes');
select is(pg_temp.found('{"liked_me": false}'), 'dora,emil', 'they liked: no');
select is(pg_temp.found('{"i_liked": true}'), 'bert,dora', 'I liked: yes');
select is(pg_temp.found('{"i_liked": false}'), 'carl,emil', 'I liked: no');
select is(pg_temp.found('{"match": true}'), 'bert', 'match: yes');
select is(pg_temp.found('{"match": false}'), 'carl,dora,emil', 'match: no');
select is(pg_temp.found('{"liked_me": true, "i_liked": false}'), 'carl', 'they liked, not liked back yet');
select is(pg_temp.found('{"active_within": 60, "liked_me": true, "match": false}'), '', 'all conditions count together');
select is(
  (select public.search_filter(pg_temp.c())),
  '{"active_within": 60, "liked_me": true, "match": false}'::jsonb,
  'the filter is saved, "no" too'
);
select throws_ok($$ select public.save_search_filter(pg_temp.c(), '{"liked_me": "yes"}') $$, '22023', null, 'a like filter is true or false');
select throws_ok($$ select public.save_search_filter(pg_temp.c(), '{"active_within": 0}') $$, '22023', null, 'the minutes start at 1');

-- Member since, in whole days.
reset role;
update public.members m set created_at = now() - case m.user_id when ids.bert then interval '2 hours' when ids.carl then interval '10 days 1 hour' when ids.dora then interval '30 days 1 hour' else interval '400 days' end
from ids where m.community_id = pg_temp.c();
set local role authenticated;
select is(pg_temp.found('{"since_max": 0}'), 'bert', 'joined today: 0 days');
select is(pg_temp.found('{"since_min": 10}'), 'carl,dora,emil', 'at least 10 days');
select is(pg_temp.found('{"since_max": 10}'), 'bert,carl', 'at most 10 days, the tenth included');
select is(pg_temp.found('{"since_min": 11, "since_max": 30}'), 'dora', 'between 11 and 30 days');
select is(pg_temp.found('{"since_min": 10, "liked_me": true}'), 'carl', 'together with another filter');
select throws_ok($$ select public.save_search_filter(pg_temp.c(), '{"since_min": -1}') $$, '22023', null, 'days are not negative');

-- A block hides the person, whatever the like filter says.
reset role;
insert into public.blocks (community_id, blocker_id, blocked_id) select pg_temp.c(), bert, anna from ids;
set local role authenticated;
select is(pg_temp.found('{"liked_me": true}'), 'carl', 'someone who blocked you is not found by their like');
reset role;
select is(has_function_privilege('anon', 'public.search_profiles_active(uuid, integer, timestamptz, uuid)', 'execute'), false, 'visitors cannot search');

select * from finish();
rollback;
