begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

-- Client feedback 261223: how many profiles the saved filter finds, for browse mode's "1 of 100".

-- Fixtures: an own test site, so no dev data is touched.
create temp table ids as select
  'test40'::text as site,
  'a4000000-0000-4000-8000-00000000000a'::uuid as anna, -- the viewer, community admin
  'a4000000-0000-4000-8000-00000000000b'::uuid as bert, -- Solo, North, looks for Solo, Gravel
  'a4000000-0000-4000-8000-00000000000c'::uuid as carl, -- Pair (two people), South, looks for both, Gravel and Road
  'a4000000-0000-4000-8000-00000000000d'::uuid as dora; -- no Status, no district, no answers
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version)
select site, 'test-40', 'Test 40', '', 'test' from ids;
create function pg_temp.c() returns uuid language sql as $$
  select id from public.communities where site = 'test40' and slug = 'test-40'
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '40@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(), 'username', u.name || '40', 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values (ids.anna, 'anna'), (ids.bert, 'bert'), (ids.carl, 'carl'), (ids.dora, 'dora')) as u (id, name);

insert into public.community_options (community_id, list, label, position) values (pg_temp.c(), 'country', '{"en": "T Land"}', 900);
insert into public.community_options (community_id, list, label, position, parent_id)
select pg_temp.c(), o.list, jsonb_build_object('en', o.name), o.position,
  case when o.list = 'district' then (select id from public.community_options where community_id = pg_temp.c() and label ->> 'en' = 'T Land') end
from (values ('status', 'T Solo', 900), ('status', 'T Pair', 901), ('substatus', 'T He', 900), ('substatus', 'T She', 901),
  ('district', 'T North', 900), ('district', 'T South', 901)) as o (list, name, position);
create temp table opt as select label ->> 'en' as name, id from public.community_options where community_id = pg_temp.c();
create function pg_temp.o(p_name text) returns uuid language sql as $$ select id from opt where name = p_name $$;
insert into public.status_slots (community_id, status_id, substatus_id, count, position)
select pg_temp.c(), pg_temp.o('T Pair'), pg_temp.o(s), 1, k from unnest(array['T He', 'T She']) with ordinality as u (s, k);

-- One choice field for everyone, and one asked of He and She.
insert into public.profile_fields (community_id, key, label, kind, searchable, position, for_substatuses)
values (pg_temp.c(), 'fixture_bike', '{"en": "Bike"}', 'pick_several', true, 990, null),
  (pg_temp.c(), 'fixture_smoke', '{"en": "Smoke"}', 'pick_one', true, 991, array[pg_temp.o('T He'), pg_temp.o('T She')]);
insert into opt select key, id from public.profile_fields where community_id = pg_temp.c() and key like 'fixture_%';
insert into public.profile_field_options (community_id, field_id, label, position)
select pg_temp.c(), pg_temp.o(v.field), jsonb_build_object('en', v.name), v.position
from (values ('fixture_bike', 'Gravel', 1), ('fixture_bike', 'Road', 2), ('fixture_smoke', 'Often', 1), ('fixture_smoke', 'Never', 2)) as v (field, name, position);
insert into opt select label ->> 'en', id from public.profile_field_options where community_id = pg_temp.c() and label ->> 'en' in ('Gravel', 'Road', 'Often', 'Never');
grant select on opt to authenticated;

update public.members m set state = 'approved', visible_in_search = true,
  role = case when m.user_id = ids.anna then 'admin' else m.role end,
  status_id = case m.user_id when ids.bert then pg_temp.o('T Solo') when ids.carl then pg_temp.o('T Pair') end,
  district_id = case m.user_id when ids.bert then pg_temp.o('T North') when ids.carl then pg_temp.o('T South') end,
  looking_for = case m.user_id when ids.bert then array[pg_temp.o('T Solo')] when ids.carl then array[pg_temp.o('T Solo'), pg_temp.o('T Pair')] else '{}' end
from ids where m.community_id = pg_temp.c();

insert into public.profile_value_options (community_id, user_id, field_id, substatus_id, n, option_id)
select pg_temp.c(), v.who, pg_temp.o(v.field), pg_temp.o(v.sub), case when v.sub is null then 0 else 1 end, pg_temp.o(v.choice)
from ids cross join lateral (values
  (ids.bert, 'fixture_bike', null, 'Gravel'), (ids.carl, 'fixture_bike', null, 'Gravel'), (ids.carl, 'fixture_bike', null, 'Road'),
  (ids.carl, 'fixture_smoke', 'T He', 'Often'), (ids.carl, 'fixture_smoke', 'T She', 'Never')) as v (who, field, sub, choice);

-- Saves the filter as the viewer: how many the count says, and how many the search lists.
create function pg_temp.counts(p_filter jsonb) returns text language plpgsql as $$
begin
  perform public.save_search_filter(pg_temp.c(), p_filter);
  return public.count_profiles(pg_temp.c()) || ' of ' || (select count(*) from public.search_profiles_active(pg_temp.c(), 100));
end
$$;
create function pg_temp.list(p_key text, variadic p_names text[]) returns jsonb language sql as $$
  select jsonb_build_object(p_key, (select jsonb_agg(pg_temp.o(n)) from unnest(p_names) as n))
$$;
create function pg_temp.fields(p_key text, p_cond jsonb) returns jsonb language sql as $$
  select jsonb_build_object('fields', jsonb_build_object(p_key, p_cond))
$$;
create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;

set local role authenticated;
select pg_temp.as_user(anna) from ids;

select is(pg_temp.counts('{}'), '3 of 3', 'nothing set: everyone but the viewer');
select is((select count(*) from public.search_profiles_active(pg_temp.c(), 1)), 1::bigint, 'the page is still as long as asked');
select is(public.count_profiles(pg_temp.c()), 3, 'the count does not follow the page');
select is(pg_temp.counts(pg_temp.list('statuses', 'T Solo')), '1 of 1', 'a Status');
select is(pg_temp.counts(pg_temp.list('statuses_not', 'T Solo')), '2 of 2', 'not a Status');
select is(pg_temp.counts(pg_temp.fields(pg_temp.o('fixture_bike')::text, pg_temp.list('options', 'Gravel'))), '2 of 2', 'a choice field');
select is(pg_temp.counts('{"text": "nobody has this"}'), '0 of 0', 'nobody');

-- Page by page gives everyone once, as many as the count.
select public.save_search_filter(pg_temp.c(), '{}');
create temp table p1 as select user_id, active_at from public.search_profiles_active(pg_temp.c(), 2);
select is((select count(distinct user_id) from (
  select user_id from p1 union all
  select s.user_id from (select * from p1 order by active_at, user_id limit 1) as l, public.search_profiles_active(pg_temp.c(), 2, l.active_at, l.user_id) as s
) as a), 3::bigint, 'the pages together are the count');

-- People the viewer can't see are not counted.
reset role;
insert into public.blocks (community_id, blocker_id, blocked_id) select pg_temp.c(), bert, anna from ids;
set local role authenticated;
select is(pg_temp.counts('{}'), '2 of 2', 'someone who blocked you is not counted');
reset role;
update public.members set visible_in_search = false where community_id = pg_temp.c() and user_id = (select carl from ids);
update public.communities set show_visibility = true where id = pg_temp.c();
set local role authenticated;
select is(pg_temp.counts('{}'), '1 of 1', 'nor someone hidden from the search');

-- Only members who are let in get a number.
reset role;
update public.members set state = 'applied' where community_id = pg_temp.c() and user_id = (select dora from ids);
set local role authenticated;
select pg_temp.as_user(dora) from ids;
select is(public.count_profiles(pg_temp.c()), 0, 'an applicant counts nobody');

reset role;
select is(has_function_privilege('anon', 'public.count_profiles(uuid)', 'execute'), false, 'visitors count nobody');
select is(has_function_privilege('authenticated', 'private.search_matches(uuid)', 'execute'), false, 'the helper is not for clients');

select * from finish();
rollback;
