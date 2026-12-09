begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

-- Feedback 261208: a field asked of several people is shown under each person's section in the
-- filter, and a condition there ('field id:sub-status id') matches that person's answer only.

create temp table ids as select
  (select id from public.communities where slug = 'biking-stockholm') as biking,
  'd0000000-0000-4000-8000-00000000320a'::uuid as anna, -- the viewer
  'd0000000-0000-4000-8000-00000000320b'::uuid as carl; -- Couple MF: The Man "Test Gravel", The Woman "Test Road"
grant select on ids to anon, authenticated;

update public.communities set privacy_version = 'test';
insert into auth.users (id, email, raw_user_meta_data)
select u.id, u.name || '@test.invalid',
  jsonb_build_object('community_id', ids.biking, 'username', 'Test ' || u.name, 'consents', '{"privacy": "test", "age_18": true}'::jsonb)
from ids cross join lateral (values (ids.anna, 'anna32'), (ids.carl, 'carl32')) as u (id, name);

create function pg_temp.option(p_list text, p_label text) returns uuid language sql stable as $$
  select o.id from public.community_options o join ids on o.community_id = ids.biking
  where o.list = p_list and o.label ->> 'en' = p_label
$$;
create function pg_temp.field() returns uuid language sql stable as $$
  select f.id from public.profile_fields f join ids on f.community_id = ids.biking where f.key = 'fixture_person_bike'
$$;
-- Anna saves a filter on the shared field, then searches: whether Carl is found.
create function pg_temp.finds_carl(p_key text, p_text text) returns boolean language sql as $$
  select public.save_search_filter((select biking from ids), jsonb_build_object('fields', jsonb_build_object(p_key, jsonb_build_object('text', p_text))));
  select exists (select 1 from public.search_profiles((select biking from ids), 100) as s where s.user_id = (select carl from ids));
$$;
grant execute on function pg_temp.option(text, text), pg_temp.field(), pg_temp.finds_carl(text, text) to anon, authenticated;

update public.members m set state = 'approved', visible_in_search = true, status_id = pg_temp.option('status', u.status)
from ids cross join lateral (values (ids.anna, 'Woman'), (ids.carl, 'Couple MF')) as u (id, status)
where m.user_id = u.id;

-- A searchable text field asked of The Man and The Woman, answered differently by each.
insert into public.profile_fields (community_id, key, label, kind, searchable, position, for_substatuses)
select biking, 'fixture_person_bike', '{"en": "fixture_person_bike"}', 'short_text', true, 990,
  array[pg_temp.option('substatus', 'The Man'), pg_temp.option('substatus', 'The Woman')]
from ids;
insert into public.profile_values (community_id, user_id, field_id, substatus_id, n, value_text)
select ids.biking, ids.carl, pg_temp.field(), pg_temp.option('substatus', v.sub), 1, v.answer
from ids cross join lateral (values ('The Man', 'Test Gravel'), ('The Woman', 'Test Road')) as v (sub, answer);

-- From here on Anna is the logged-in user.
select set_config('request.jwt.claims', json_build_object('sub', anna, 'role', 'authenticated')::text, true) from ids;

select is(pg_temp.finds_carl(pg_temp.field()::text, 'gravel'), true, 'a plain field id still matches anyone''s answer (saved filters keep working)');
select is(pg_temp.finds_carl(pg_temp.field() || ':' || pg_temp.option('substatus', 'The Man'), 'gravel'), true, 'The Man''s condition matches The Man''s answer');
select is(pg_temp.finds_carl(pg_temp.field() || ':' || pg_temp.option('substatus', 'The Woman'), 'gravel'), false, 'The Woman''s condition does not match The Man''s answer');
select is(pg_temp.finds_carl(pg_temp.field() || ':' || pg_temp.option('substatus', 'The Woman'), 'road'), true, 'The Woman''s condition matches The Woman''s answer');

select is(
  (select search_filter -> 'fields' from public.members m join ids on m.community_id = ids.biking and m.user_id = ids.anna),
  jsonb_build_object(pg_temp.field() || ':' || pg_temp.option('substatus', 'The Woman'), '{"text": "road"}'::jsonb),
  'a per-person key is saved as given');

-- A sub-status the field is not asked of, or not a sub-status at all: left out.
select public.save_search_filter((select biking from ids), jsonb_build_object('fields', jsonb_build_object(
  pg_temp.field() || ':' || pg_temp.option('status', 'Family'), '{"text": "x"}'::jsonb)));
select is((select search_filter -> 'fields' from public.members m join ids on m.community_id = ids.biking and m.user_id = ids.anna), null,
  'a key for a sub-status the field is not asked of is dropped');
select public.save_search_filter((select biking from ids), jsonb_build_object('fields', jsonb_build_object(
  pg_temp.field() || ':not-a-uuid', '{"text": "x"}'::jsonb)));
select is((select search_filter -> 'fields' from public.members m join ids on m.community_id = ids.biking and m.user_id = ids.anna), null,
  'a malformed key is dropped');

select * from finish();
rollback;
