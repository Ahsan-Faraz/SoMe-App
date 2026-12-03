begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

-- Fixtures: an own test site, so no dev data is touched -----------------------------------------
create temp table ids as select
  'test27'::text as site,
  'a2700000-0000-4000-8000-00000000000a'::uuid as pat,  -- platform admin
  'a2700000-0000-4000-8000-00000000000b'::uuid as anna, -- login only
  'a2700000-0000-4000-8000-00000000000c'::uuid as bert, -- login only
  'a2700000-0000-4000-8000-00000000000d'::uuid as carl, -- account in 'old' (not applied yet)
  'a2700000-0000-4000-8000-00000000000e'::uuid as dina, -- rejected in 'old'
  'a2700000-0000-4000-8000-00000000000f'::uuid as erik, -- unconfirmed sign-up
  'a2700000-0000-4000-8000-000000000010'::uuid as fred; -- login on another site
grant select on ids to anon, authenticated;
create temp table saved (name text primary key, id uuid);
grant select, insert on saved to authenticated;

insert into public.communities (site, slug, name, headline, privacy_version)
select site, 'test-old-27', 'Test Old 27', '', 'test' from ids;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.id || '@' || u.site || '.login.invalid', u.confirmed,
  jsonb_build_object('site', u.site, 'login_email', u.name || '27@test.invalid')
from ids cross join lateral (values
  (ids.pat, 'pat', ids.site, now()), (ids.anna, 'anna', ids.site, now()), (ids.bert, 'bert', ids.site, now()),
  (ids.erik, 'erik', ids.site, null::timestamptz), (ids.fred, 'fred', 'test27-other', now())
) as u (id, name, site, confirmed);
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '27@test.invalid', now(),
  jsonb_build_object('community_id', c.id, 'username', 'Test ' || u.name, 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values (ids.carl, 'carl'), (ids.dina, 'dina')) as u (id, name)
join public.communities c on c.site = ids.site and c.slug = 'test-old-27';
update public.members set state = 'rejected' where user_id = (select dina from ids);
insert into public.platform_admins (user_id) select pat from ids;

create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.old() returns uuid language sql as $$
  select id from public.communities where site = 'test27' and slug = 'test-old-27'
$$;
create function pg_temp.member(p_community uuid, p_user uuid) returns text language sql as $$
  select username || ':' || role || ':' || state from public.members where community_id = p_community and user_id = p_user
$$;

-- Who may call it ------------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select public.add_community_admin(pg_temp.old(), 'anna27@test.invalid', 'Test anna') $$, '42501', null, 'anon cannot appoint');
set local role authenticated;
select pg_temp.as_user(anna) from ids;
select throws_ok($$ select public.add_community_admin(pg_temp.old(), 'anna27@test.invalid', 'Test anna') $$, '42501', null, 'a login that is not platform admin cannot appoint');
select throws_ok($$ select public.create_community_with_admin('test27', 'test-new-27', 'Test New', '', 'anna27@test.invalid', 'Test anna') $$, '42501', null, 'nor create a community');

-- Create a community with its admin ------------------------------------------------------------
select pg_temp.as_user(pat) from ids;
select throws_ok($$ select public.create_community_with_admin('test27', 'test-new-27', 'Test New', '', 'nobody27@test.invalid', 'Test anna') $$, 'P0002', null, 'an email with no login is refused');
select throws_ok($$ select public.create_community_with_admin('test27', 'test-new-27', 'Test New', '', 'erik27@test.invalid', 'Test erik') $$, 'P0002', null, 'an unconfirmed sign-up is refused');
select throws_ok($$ select public.create_community_with_admin('test27', 'test-new-27', 'Test New', '', 'fred27@test.invalid', 'Test fred') $$, 'P0002', null, 'a login of another site is refused');
select throws_ok($$ select public.create_community_with_admin('test27', 'test-new-27', 'Test New', '', 'anna27@test.invalid', '  ') $$, '23502', null, 'a username is needed');
select throws_ok($$ select public.create_community_with_admin('test27', 'test-new-27', 'Test New', '', 'anna27@test.invalid', 'a@b') $$, '23514', null, 'a username with @ is refused');
select throws_ok($$ select public.create_community_with_admin('test27', 'test-old-27', 'Test New', '', 'anna27@test.invalid', 'Test anna') $$, '23505', null, 'a taken address is refused');
reset role;
select is((select count(*)::int from public.communities where site = 'test27' and slug = 'test-new-27'), 0, 'a refused create leaves no community behind');
set local role authenticated;

insert into saved select 'new', public.create_community_with_admin('test27', ' Test-New-27 ', 'Test New', 'Hi', '  ANNA27@test.invalid ', ' Test anna ');
reset role;
select is(pg_temp.member((select id from saved where name = 'new'), (select anna from ids)), 'Test anna:admin:approved', 'the community is created with Anna as its approved admin');
set local role authenticated;
select results_eq(
  $$ select members, admins from public.platform_communities('test27') where id = (select id from saved where name = 'new') $$,
  $$ values (1, '{Test anna}'::text[]) $$,
  'the platform screen lists her as its admin'
);
reset role;
select is((select count(*)::int from public.members where community_id = (select id from saved where name = 'new') and is_system), 1, 'it has its No-reply account');
select is((select count(*)::int from public.member_consents where community_id = (select id from saved where name = 'new')), 0, 'no consents are made up for the appointed admin');
set local role authenticated;

-- Appoint by email in an existing community ----------------------------------------------------
select lives_ok($$ select public.add_community_admin(pg_temp.old(), 'bert27@test.invalid', 'Test bert') $$, 'a login with no account there is appointed');
reset role;
select is(pg_temp.member(pg_temp.old(), (select bert from ids)), 'Test bert:admin:approved', 'and gets an approved admin account with the given username');
set local role authenticated;
select is(
  (public.add_community_admin(pg_temp.old(), 'carl27@test.invalid', 'Other name') -> 'files'),
  '[]'::jsonb,
  'an account still filling in its profile is appointed (no application media to remove)'
);
reset role;
select is(pg_temp.member(pg_temp.old(), (select carl from ids)), 'Test carl:admin:approved', 'it keeps its own username');
set local role authenticated;
select lives_ok($$ select public.add_community_admin(pg_temp.old(), 'carl27@test.invalid', '') $$, 'appointing an admin again needs no username');
select throws_ok($$ select public.add_community_admin(pg_temp.old(), 'anna27@test.invalid', 'test BERT') $$, '23505', null, 'a username taken in the community is refused');
select throws_ok($$ select public.add_community_admin(pg_temp.old(), 'anna27@test.invalid', '') $$, '23502', null, 'a login with no account there needs a username');
select throws_ok($$ select public.add_community_admin(pg_temp.old(), 'dina27@test.invalid', 'Test dina') $$, '42501', null, 'a rejected account is not appointed');
select throws_ok($$ select public.add_community_admin('a2700000-0000-4000-8000-0000000000ff', 'anna27@test.invalid', 'Test anna') $$, '22023', null, 'an unknown community is refused');
select lives_ok($$ select public.set_community_admin(pg_temp.old(), 'Test bert', false) $$, 'an appointed admin can be made a member again by username');

select * from finish();
rollback;
