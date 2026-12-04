begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

-- Fixtures: an own test site, so no dev data is touched -----------------------------------------
create temp table ids as select
  'test30'::text as site,
  'a3000000-0000-4000-8000-00000000000a'::uuid as admin,
  'a3000000-0000-4000-8000-00000000000b'::uuid as member;
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version)
select site, 'test-start-30', 'Test Start 30', '', 'test' from ids;

create function pg_temp.c() returns uuid language sql as $$
  select id from public.communities where site = 'test30' and slug = 'test-start-30'
$$;
create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
-- A start page image the admin uploaded: {community}/start/{uuid}.webp.
create function pg_temp.img(p_n integer) returns text language sql as $$
  select pg_temp.c() || '/start/a3000000-0000-4000-8000-00000000000' || p_n || '.webp'
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '30@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(), 'username', 'Test ' || u.name, 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values (ids.admin, 'admin'), (ids.member, 'member')) as u (id, name);
update public.members set state = 'approved', role = 'admin' where user_id = (select admin from ids);
update public.members set state = 'approved' where user_id = (select member from ids);
insert into storage.objects (bucket_id, name) select 'profile', pg_temp.img(n) from generate_series(1, 3) as n;

select is((select color_scheme from public.communities where id = pg_temp.c()), 'dark', 'a community is dark by default');

-- The second start page image --------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user(member) from ids;
select throws_ok(
  $$ select public.save_start_page(pg_temp.c(), jsonb_build_object('headline', '', 'about', '[]'::jsonb, 'about_image', pg_temp.img(1))) $$,
  '42501', null, 'only the community admin saves the start page'
);
select pg_temp.as_user(admin) from ids;
select throws_ok(
  $$ select public.save_start_page(pg_temp.c(), jsonb_build_object('headline', '', 'about', '[]'::jsonb, 'about_image', pg_temp.c() || '/start/a3000000-0000-4000-8000-000000000009.webp')) $$,
  '22023', null, 'an image that was never uploaded is refused'
);
select throws_ok(
  $$ select public.save_start_page(pg_temp.c(), '{"headline": "", "about": [], "about_image": 5}') $$,
  '22023', null, 'about_image must be a text or null'
);
select is(
  public.save_start_page(pg_temp.c(), jsonb_build_object('headline', 'Hi', 'about', '["One"]'::jsonb, 'image', pg_temp.img(1), 'about_image', pg_temp.img(2))),
  '{}'::text[],
  'both images are saved; nothing to delete yet'
);
reset role;
select is(
  (select concat_ws('|', hero_path = pg_temp.img(1), about_path = pg_temp.img(2), headline, about[1]) from public.communities where id = pg_temp.c()),
  't|t|Hi|One',
  'the texts and both images are stored'
);
set local role authenticated;
select is(
  public.save_start_page(pg_temp.c(), jsonb_build_object('headline', 'Hi', 'about', '["One"]'::jsonb, 'about_image', pg_temp.img(3))),
  array[pg_temp.img(2)],
  'a new second image returns the replaced file; the top image stays'
);
select is(
  public.save_start_page(pg_temp.c(), jsonb_build_object('headline', 'Hi', 'about', '["One"]'::jsonb, 'image', null, 'about_image', null)),
  array[pg_temp.img(1), pg_temp.img(3)],
  'back to the built-in pictures: both uploaded files are returned'
);
select is(
  public.save_start_page(pg_temp.c(), '{"headline": "Hi", "about": ["One"]}'),
  '{}'::text[],
  'left out, the images stay as they are'
);
reset role;
select is((select about_path from public.communities where id = pg_temp.c()), null, 'no second image: the built-in picture');

-- The colour scheme ------------------------------------------------------------------------------
set local role authenticated;
select lives_ok(
  $$ select public.save_community_settings(pg_temp.c(), '{"application_text": "", "require_app_image": false, "require_app_text": false,
     "require_app_names": false, "direct_join": false, "color_scheme": "light"}') $$,
  'the admin picks light'
);
select throws_ok(
  $$ select public.save_community_settings(pg_temp.c(), '{"application_text": "", "require_app_image": false, "require_app_text": false,
     "require_app_names": false, "direct_join": false, "color_scheme": "blue"}') $$,
  '22023', null, 'an unknown colour scheme is refused'
);
select public.save_community_settings(pg_temp.c(), '{"application_text": "", "require_app_image": false, "require_app_text": false,
  "require_app_names": false, "direct_join": false}');
reset role;
select is((select color_scheme from public.communities where id = pg_temp.c()), 'light', 'a save without the key (the older build) keeps it');

select * from finish();
rollback;
