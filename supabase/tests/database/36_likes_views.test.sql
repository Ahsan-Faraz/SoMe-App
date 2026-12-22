begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

-- Fixtures: an own test site, so no dev data is touched.
create temp table ids as select
  'test36'::text as site,
  'a3600000-0000-4000-8000-00000000000a'::uuid as anna, -- community admin
  'a3600000-0000-4000-8000-00000000000b'::uuid as bert, -- approved member
  'a3600000-0000-4000-8000-00000000000c'::uuid as carl, -- approved member, blocked by anna
  'a3600000-0000-4000-8000-00000000000d'::uuid as dora; -- still applying
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version)
select site, 'test-likes-36', 'Test Likes 36', '', 'test' from ids;
create function pg_temp.c() returns uuid language sql as $$
  select id from public.communities where site = 'test36' and slug = 'test-likes-36'
$$;
create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '36@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(), 'username', 'Test ' || u.name, 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values (ids.anna, 'anna'), (ids.bert, 'bert'), (ids.carl, 'carl'), (ids.dora, 'dora')) as u (id, name);
update public.members set state = 'approved', role = 'admin' where user_id = (select anna from ids);
update public.members set state = 'approved' where user_id in ((select bert from ids), (select carl from ids));
insert into public.blocks (community_id, blocker_id, blocked_id) select pg_temp.c(), anna, carl from ids;

set local role authenticated;

-- Likes -------------------------------------------------------------------------------------------

select pg_temp.as_user(bert) from ids;
select is(public.set_like(pg_temp.c(), (select anna from ids), true) - 'likes', '{"i_like": true, "likes_me": false}', 'bert likes anna');
select is(public.profile_social(pg_temp.c(), (select anna from ids)) ? 'likes', false, 'nobody else sees how many likes anna has');
select is(public.set_like(pg_temp.c(), (select anna from ids), true), '{"i_like": true, "likes_me": false}', 'liking twice is fine, and gives no total');
select throws_ok(format('select public.set_like(%L, %L, true)', pg_temp.c(), (select bert from ids)), '42501', null, 'you cannot like yourself');
select throws_ok(format('select public.set_like(%L, %L, true)', pg_temp.c(), (select dora from ids)), '42501', null, 'nor someone still applying');

select pg_temp.as_user(anna) from ids;
select is(public.profile_social(pg_temp.c(), (select bert from ids)) ->> 'likes_me', 'true', 'anna sees that bert liked her');
select is((public.profile_social(pg_temp.c(), (select anna from ids)) ->> 'new_likes')::integer, 1, 'one new like on her own profile');
select is(public.profile_social(pg_temp.c(), (select bert from ids)) ? 'new_likes', false, 'someone else''s profile has no new counts');
select throws_ok(format('select public.set_like(%L, %L, true)', pg_temp.c(), (select carl from ids)), '42501', null, 'no like across a block');
select is(public.profile_social(pg_temp.c(), (select carl from ids)), null, 'no like line across a block');

select is((select string_agg(username || ':' || match || ':' || is_new, ',') from public.my_likes(pg_temp.c())), 'Test bert:false:true', 'her likes list: bert, new, no match');
select is(public.set_like(pg_temp.c(), (select bert from ids), true) - 'likes', '{"i_like": true, "likes_me": true}', 'anna likes back');
select is((select match from public.my_likes(pg_temp.c())), true, 'now it is a match');

select public.mark_social_seen(pg_temp.c(), 'likes');
select is((public.profile_social(pg_temp.c(), (select anna from ids)) ->> 'new_likes')::integer, 0, 'opening the list clears the new likes');
select is((public.profile_social(pg_temp.c(), (select anna from ids)) ->> 'likes')::integer, 1, 'the total stays');
select throws_ok(format('select public.mark_social_seen(%L, %L)', pg_temp.c(), 'other'), '22023', null, 'only likes or views');

select pg_temp.as_user(bert) from ids;
select is(public.set_like(pg_temp.c(), (select anna from ids), false) ->> 'i_like', 'false', 'bert takes his like back');
select pg_temp.as_user(anna) from ids;
select is((select count(*)::integer from public.my_likes(pg_temp.c())), 0, 'gone from her list');

-- Views -------------------------------------------------------------------------------------------

select pg_temp.as_user(bert) from ids;
select public.record_profile_view(pg_temp.c(), (select anna from ids));
select public.record_profile_view(pg_temp.c(), (select anna from ids));
select public.record_profile_view(pg_temp.c(), (select bert from ids));
select pg_temp.as_user(carl) from ids;
select public.record_profile_view(pg_temp.c(), (select anna from ids));
select pg_temp.as_user(dora) from ids;
select public.record_profile_view(pg_temp.c(), (select anna from ids));

reset role;
select is((select count(*)::integer from public.profile_views where community_id = pg_temp.c()), 1,
  'one row: bert once; not his own profile, not across a block, not an applicant');

set local role authenticated;
select pg_temp.as_user(anna) from ids;
select is((public.profile_social(pg_temp.c(), (select anna from ids)) ->> 'new_views')::integer, 1, 'one new visitor');
select is((public.profile_social(pg_temp.c(), (select anna from ids)) ->> 'views')::integer, 1, 'all views: one, a second visit within 5 minutes is not counted');
reset role;
update public.profile_views set viewed_at = now() - interval '6 minutes' where community_id = pg_temp.c();
set local role authenticated;
select pg_temp.as_user(bert) from ids;
select public.record_profile_view(pg_temp.c(), (select anna from ids));
select ok(public.profile_social(pg_temp.c(), (select anna from ids)) ->> 'views' is null, 'others see no views count');
select pg_temp.as_user(anna) from ids;
select is((public.profile_social(pg_temp.c(), (select anna from ids)) ->> 'views')::integer, 2, 'a visit after 5 minutes counts again: all views 2');
select is((select count(*)::integer from public.my_visitors(pg_temp.c())), 1, 'still one row in her visitors list');
select is((select username || ':' || i_like || ':' || likes_me || ':' || is_new from public.my_visitors(pg_temp.c())), 'Test bert:true:false:true', 'her visitors: bert, she likes him, new');
select public.mark_social_seen(pg_temp.c(), 'views');
select is((public.profile_social(pg_temp.c(), (select anna from ids)) ->> 'new_views')::integer, 0, 'opening the list clears the new visitors');

-- Like texts --------------------------------------------------------------------------------------

select public.save_like_texts(pg_temp.c(), '{"likeButton": " Gilla ", "match": ""}');
reset role;
select is((select like_texts from public.communities where id = pg_temp.c()), '{"likeButton": "Gilla"}', 'trimmed; an empty text means the default');
set local role authenticated;
select throws_ok(format('select public.save_like_texts(%L, %L)', pg_temp.c(), '{"other": "x"}'), '22023', null, 'unknown keys are refused');
select pg_temp.as_user(bert) from ids;
select throws_ok(format('select public.save_like_texts(%L, %L)', pg_temp.c(), '{"liked": "x"}'), '42501', null, 'only the community admin');

-- No client reads the tables directly.
select throws_ok('select count(*) from public.profile_likes', '42501', null, 'clients cannot read profile_likes');

select * from finish();
rollback;
