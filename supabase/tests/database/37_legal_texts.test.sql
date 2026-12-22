begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

-- Fixtures: an own test site, so no dev data is touched.
create temp table ids as select
  'a3700000-0000-4000-8000-00000000000a'::uuid as anna, -- community admin
  'a3700000-0000-4000-8000-00000000000b'::uuid as bert; -- approved member
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version) values ('test37', 'test-legal-37', 'Test Legal 37', '', 'test');
create function pg_temp.c() returns uuid language sql as $$
  select id from public.communities where site = 'test37' and slug = 'test-legal-37'
$$;
create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '37@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(), 'username', 'Test ' || u.name, 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values (ids.anna, 'anna'), (ids.bert, 'bert')) as u (id, name);
update public.members set state = 'approved', role = 'admin' where user_id = (select anna from ids);
update public.members set state = 'approved' where user_id = (select bert from ids);

set local role authenticated;

select pg_temp.as_user(bert) from ids;
select throws_ok($$ select public.save_legal_texts(pg_temp.c(), 'a', 'b') $$, '42501', null, 'a member cannot change the texts');

select pg_temp.as_user(anna) from ids;
select public.save_legal_texts(pg_temp.c(), E'  # Rules\nBe nice \n', '');
select is((select terms_text from public.communities where id = pg_temp.c()), E'# Rules\nBe nice', 'the admin saves the terms, trimmed');
select is((select privacy_text from public.communities where id = pg_temp.c()), null, 'an empty text is none');
select is((select privacy_version from public.communities where id = pg_temp.c()), 'test', 'other terms keep the privacy version');

select public.save_legal_texts(pg_temp.c(), '', 'Our privacy');
select is((select terms_text from public.communities where id = pg_temp.c()), null, 'emptied terms are none again');
select isnt((select privacy_version from public.communities where id = pg_temp.c()), 'test', 'a new privacy text has a new version');
create temp table v as select privacy_version from public.communities where id = pg_temp.c();
select public.save_legal_texts(pg_temp.c(), 'x', 'Our privacy');
select is((select privacy_version from public.communities where id = pg_temp.c()), (select privacy_version from v), 'the same privacy text keeps its version');

select throws_ok($$ select public.save_legal_texts(pg_temp.c(), repeat('a', 30001), '') $$, '22001', null, 'at most 30000 characters');
select throws_ok($$ select public.save_legal_texts(pg_temp.c(), null, '') $$, '22023', null, 'both texts are needed');

set local role anon;
select is((select privacy_text from public.communities where id = pg_temp.c()), 'Our privacy', 'anyone can read the texts');
select throws_ok($$ select public.save_legal_texts(pg_temp.c(), 'a', 'b') $$, '42501', null, 'visitors cannot save them');

select * from finish();
rollback;
