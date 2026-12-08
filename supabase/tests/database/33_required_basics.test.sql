begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

-- Feedback 261208: Profile image, Age, Country and District can be required before applying.

create temp table ids as select
  (select id from public.communities where slug = 'biking-stockholm') as biking,
  'd0000000-0000-4000-8000-00000000330a'::uuid as anna, -- applicant, Woman
  'd0000000-0000-4000-8000-00000000330b'::uuid as ivan; -- community admin
grant select on ids to anon, authenticated;

update public.communities set privacy_version = 'test';
insert into auth.users (id, email, raw_user_meta_data)
select u.id, u.name || '@test.invalid',
  jsonb_build_object('community_id', ids.biking, 'username', 'Test ' || u.name, 'consents', '{"privacy": "test", "age_18": true}'::jsonb)
from ids cross join lateral (values (ids.anna, 'anna33'), (ids.ivan, 'ivan33')) as u (id, name);

create function pg_temp.option(p_list text, p_label text) returns uuid language sql stable as $$
  select o.id from public.community_options o join ids on o.community_id = ids.biking
  where o.list = p_list and o.label ->> 'en' = p_label
$$;
create function pg_temp.filled() returns boolean language sql stable as $$
  select private.required_filled((select biking from ids), (select anna from ids))
$$;

-- No required builder fields here, so only the Status and the basic fields count.
update public.profile_fields set required = false where community_id = (select biking from ids);
update public.communities set show_photo = true, show_age = true, show_country = true, show_district = true
where id = (select biking from ids);
update public.members set status_id = pg_temp.option('status', 'Woman') where user_id = (select anna from ids);
update public.members set state = 'approved', role = 'admin' where user_id = (select ivan from ids);

select is(pg_temp.filled(), true, 'nothing required: a Status is enough');

select set_config('request.jwt.claims', json_build_object('sub', ivan, 'role', 'authenticated')::text, true) from ids;
select public.save_required_builtins((select biking from ids), array['country', 'age']);
select is((select required_builtins from public.communities where id = (select biking from ids)), array['age', 'country'], 'the admin saves which basic fields are required');
select throws_ok($$ select public.save_required_builtins((select biking from ids), array['place']) $$, '22023', null, 'only photo, age, country and district can be required');
select set_config('request.jwt.claims', json_build_object('sub', anna, 'role', 'authenticated')::text, true) from ids;
select throws_ok($$ select public.save_required_builtins((select biking from ids), array['age']) $$, '42501', null, 'a member cannot change it');
select set_config('request.jwt.claims', '', true);

select is(pg_temp.filled(), false, 'country and age required, neither filled');
update public.members set country_id = pg_temp.option('country', 'Sweden') where user_id = (select anna from ids);
select is(pg_temp.filled(), false, 'country filled, birth date still missing');
insert into public.profile_people (community_id, user_id, substatus_id, n, birth_date)
select ids.biking, ids.anna, s.substatus_id, s.n, date '1990-01-01'
from ids cross join lateral private.status_people(pg_temp.option('status', 'Woman')) as s;
select is(pg_temp.filled(), true, 'country and birth date filled');

update public.communities set show_age = false where id = (select biking from ids);
delete from public.profile_people where user_id = (select anna from ids);
select is(pg_temp.filled(), true, 'a required basic field the community does not show does not count');

update public.communities set required_builtins = array['photo'] where id = (select biking from ids);
select is(pg_temp.filled(), false, 'a required profile image is missing');

select * from finish();
rollback;
