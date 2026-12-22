begin;
create extension if not exists pgtap with schema extensions;

select plan(23);

-- Client feedback 261220: the NOT choices of the profile filter, and groups that look read to
-- someone just added.

-- Fixtures: an own test site, so no dev data is touched.
create temp table ids as select
  'test39'::text as site,
  'a3900000-0000-4000-8000-00000000000a'::uuid as anna, -- the viewer, community admin
  'a3900000-0000-4000-8000-00000000000b'::uuid as bert, -- Solo, North, looks for Solo, Gravel
  'a3900000-0000-4000-8000-00000000000c'::uuid as carl, -- Pair (two people), South, looks for both, Gravel and Road
  'a3900000-0000-4000-8000-00000000000d'::uuid as dora; -- no Status, no district, no answers
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version)
select site, 'test-39', 'Test 39', '', 'test' from ids;
create function pg_temp.c() returns uuid language sql as $$
  select id from public.communities where site = 'test39' and slug = 'test-39'
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '39@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(), 'username', u.name || '39', 'consents', '{"privacy": "test"}'::jsonb)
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

-- Saves the filter as Anna and names whom the search finds.
create function pg_temp.found(p_filter jsonb) returns text language plpgsql as $$
begin
  perform public.save_search_filter(pg_temp.c(), p_filter);
  return (select coalesce(string_agg(left(username, 4), ',' order by username), '') from public.search_profiles_active(pg_temp.c(), 30));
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

select is(pg_temp.found('{}'), 'bert,carl,dora', 'nothing set: everyone');
select is(pg_temp.found(pg_temp.list('statuses_not', 'T Solo')), 'carl,dora', 'not Solo: someone without a Status stays');
select is(pg_temp.found(pg_temp.list('statuses_not', 'T Solo', 'T Pair')), 'dora', 'not Solo and not Pair');
select is(pg_temp.found(pg_temp.list('districts_not', 'T South')), 'bert,dora', 'not South');
select is(pg_temp.found(pg_temp.list('looking_for_not', 'T Pair')), 'bert,dora', 'not looking for Pair, also when they look for more');
select is(pg_temp.found(pg_temp.list('looking_for', 'T Solo') || pg_temp.list('looking_for_not', 'T Pair')), 'bert', 'looking for Solo, not for Pair');
select is(pg_temp.found(pg_temp.fields(pg_temp.o('fixture_bike')::text, pg_temp.list('options_not', 'Road'))), 'bert,dora', 'a choice field: not Road, no answer stays');
select is(pg_temp.found(pg_temp.fields(pg_temp.o('fixture_bike')::text, pg_temp.list('options', 'Gravel') || pg_temp.list('options_not', 'Road'))), 'bert', 'Gravel but not Road');
select is(pg_temp.found(pg_temp.fields(pg_temp.o('fixture_bike')::text, pg_temp.list('options', 'Gravel'))), 'bert,carl', 'a plain choice works as before');
select is(pg_temp.found(pg_temp.fields(pg_temp.o('fixture_smoke') || ':' || pg_temp.o('T He'), pg_temp.list('options_not', 'Often'))), 'bert,dora', 'one person''s answer: he often smokes, so the pair is out');
select is(pg_temp.found(pg_temp.fields(pg_temp.o('fixture_smoke') || ':' || pg_temp.o('T She'), pg_temp.list('options_not', 'Often'))), 'bert,carl,dora', 'the other person''s answer does not count');
select is(pg_temp.found(pg_temp.fields(pg_temp.o('fixture_smoke')::text, pg_temp.list('options_not', 'Often'))), 'bert,dora', 'without a person: nobody in the profile');
select is(pg_temp.found(pg_temp.list('statuses_not', 'T Solo') || pg_temp.list('districts', 'T South')), 'carl', 'together with another filter');
select is(public.search_filter(pg_temp.c()), pg_temp.list('statuses_not', 'T Solo') || pg_temp.list('districts', 'T South'), 'the NOT choices are saved');
select is(pg_temp.found(jsonb_build_object('statuses_not', jsonb_build_array('not-an-id'))), 'bert,carl,dora', 'an unknown choice is dropped');
select throws_ok($$ select public.save_search_filter(pg_temp.c(), '{"statuses_not": "x"}') $$, '22023', null, 'the NOT choices are a list');

-- A part of the profile the community hides is not searched, with NOT either.
reset role;
update public.communities set show_district = false where id = pg_temp.c();
set local role authenticated;
select is(pg_temp.found(pg_temp.list('districts_not', 'T South')), 'bert,carl,dora', 'a hidden district does not count');

-- Added to a group with posts in it --------------------------------------------------------------
create temp table grp as select public.save_group(pg_temp.c(), null, '{"name": "Test Open", "history": true}') as id;
select public.send_message(pg_temp.c(), id, 'Old ' || n) from grp, generate_series(1, 3) as n;
select public.set_group_member(pg_temp.c(), grp.id, bert, true) from grp, ids;

select pg_temp.as_user(bert) from ids;
select is((select unread from public.chat_list(pg_temp.c()) where name = 'Test Open'), 0::bigint, 'just added: nothing is unread');
select is((select h.last_read_seq from grp, public.chat_header(pg_temp.c(), grp.id) as h), 3::bigint, 'the group opens at its newest post');
select is((select count(*) from grp, public.list_messages(pg_temp.c(), grp.id)), 3::bigint, 'the history is still there to read');

select pg_temp.as_user(anna) from ids;
select public.send_message(pg_temp.c(), id, 'New') from grp;
select pg_temp.as_user(bert) from ids;
select is((select unread from public.chat_list(pg_temp.c()) where name = 'Test Open'), 1::bigint, 'a post after that counts as new');

reset role;
select is(has_function_privilege('authenticated', 'private.filter_options(uuid, jsonb)', 'execute'), false, 'the helper is not for clients');
select is(has_function_privilege('anon', 'public.save_search_filter(uuid, jsonb)', 'execute'), false, 'visitors save no filter');

select * from finish();
rollback;
