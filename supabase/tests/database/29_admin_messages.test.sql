begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

-- Fixtures: an own test site, so no dev data is touched -----------------------------------------
-- 'ask' reviews applications (asks for a text only); 'open' is direct join.
create temp table ids as select
  'test29'::text as site,
  'a2900000-0000-4000-8000-00000000000a'::uuid as anna, -- applicant in 'ask'
  'a2900000-0000-4000-8000-00000000000b'::uuid as bert, -- applicant in 'open'
  'a2900000-0000-4000-8000-00000000000c'::uuid as carl, -- approved member of 'ask'
  'a2900000-0000-4000-8000-00000000000d'::uuid as dave, -- community admin of 'ask'
  'a2900000-0000-4000-8000-00000000000e'::uuid as erik, -- applicant in 'ask', approved without a welcome
  '00000000-0000-4000-8000-000000000001'::uuid as noreply;
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version, require_app_text, require_app_image, require_app_names)
select site, 'test-ask-29', 'Test Ask 29', '', 'test', true, false, false from ids;
insert into public.communities (site, slug, name, headline, privacy_version, require_app_text, require_app_image, require_app_names, direct_join)
select site, 'test-open-29', 'Test Open 29', '', 'test', true, false, false, true from ids;
insert into public.community_options (community_id, list, label, position)
select id, 'status', '{"en": "Rider"}', 0 from public.communities where site = 'test29';

create function pg_temp.c(p_slug text) returns uuid language sql as $$
  select id from public.communities where site = 'test29' and slug = p_slug
$$;
create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
-- The DM of two people in a community, and its newest post (read past RLS, whoever the test acts as).
create function pg_temp.dm(p_slug text, p_a uuid, p_b uuid) returns uuid language sql security definer as $$
  select id from public.chats where community_id = pg_temp.c(p_slug) and kind = 'dm' and dm_user_a = least(p_a, p_b) and dm_user_b = greatest(p_a, p_b)
$$;
create function pg_temp.last_post(p_chat uuid) returns text language sql security definer as $$
  select m.author_id || '|' || m.body from public.messages m where m.chat_id = p_chat order by m.seq desc limit 1
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '29@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(u.slug), 'username', 'Test ' || u.name, 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values
  (ids.anna, 'anna', 'test-ask-29'), (ids.bert, 'bert', 'test-open-29'), (ids.carl, 'carl', 'test-ask-29'),
  (ids.dave, 'dave', 'test-ask-29'), (ids.erik, 'erik', 'test-ask-29')
) as u (id, name, slug);
update public.members set state = 'approved' where user_id = (select carl from ids);
update public.members set state = 'approved', role = 'admin' where user_id = (select dave from ids);
-- Everyone applying has picked a Status, so a complete draft is sent at once.
update public.members m set status_id = o.id
from public.community_options o
where o.community_id = m.community_id and m.user_id in (select anna from ids union all select bert from ids union all select erik from ids);
update public.communities set welcome_message = 'Hej och välkommen' where id = pg_temp.c('test-open-29');

-- Settings: the welcome message ------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user(dave) from ids;
select lives_ok(
  $$ select public.save_community_settings(pg_temp.c('test-ask-29'), '{"application_text": "", "require_app_image": false, "require_app_text": true,
     "require_app_names": false, "direct_join": false, "welcome_message": "  Welcome!  "}') $$,
  'the admin saves a welcome message'
);
select throws_ok(
  $$ select public.save_community_settings(pg_temp.c('test-ask-29'), jsonb_build_object('application_text', '', 'require_app_image', false,
     'require_app_text', true, 'require_app_names', false, 'direct_join', false, 'welcome_message', repeat('x', 4001))) $$,
  '22023', null, 'a welcome message over 4000 characters is refused'
);
select public.save_community_settings(pg_temp.c('test-ask-29'), '{"application_text": "", "require_app_image": false, "require_app_text": true,
  "require_app_names": false, "direct_join": false}');
reset role;
select is((select welcome_message from public.communities where id = pg_temp.c('test-ask-29')), 'Welcome!', 'saved trimmed; a save without the key (the older build) keeps it');

-- Anna applies -----------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user(anna) from ids;
select public.save_application(pg_temp.c('test-ask-29'), '{"message": "Hi"}');
select is(public.send_application(pg_temp.c('test-ask-29')) ->> 'state', 'applied', 'Anna''s application is sent');

-- The email when the admin writes ----------------------------------------------------------------
select pg_temp.as_user(dave) from ids;
select is(public.applicant_notice(pg_temp.c('test-ask-29'), public.open_dm(pg_temp.c('test-ask-29'), (select anna from ids))), null, 'no email before the admin has written');
select public.send_message(pg_temp.c('test-ask-29'), pg_temp.dm('test-ask-29', (select dave from ids), (select anna from ids)), 'Hello Anna');
select is(
  public.applicant_notice(pg_temp.c('test-ask-29'), pg_temp.dm('test-ask-29', (select dave from ids), (select anna from ids))) ->> 'username',
  'Test anna',
  'after the admin writes, the applicant is emailed'
);
select ok(
  public.applicant_notice(pg_temp.c('test-ask-29'), pg_temp.dm('test-ask-29', (select dave from ids), (select anna from ids))) is null,
  'a second message within 3 hours sends no second email'
);
select pg_temp.as_user(anna) from ids;
select is(public.applicant_notice(pg_temp.c('test-ask-29'), pg_temp.dm('test-ask-29', (select dave from ids), (select anna from ids))), null, 'an applicant gets no answer');
set local role anon;
select throws_ok($$ select public.applicant_notice(pg_temp.c('test-ask-29'), gen_random_uuid()) $$, '42501', null, 'anon cannot call it');

-- Approval posts the welcome message -------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user(dave) from ids;
select lives_ok(
  $$ select public.decide_application((select id from public.applications where user_id = (select anna from ids)), 'approved') $$,
  'the admin approves Anna'
);
select is(
  pg_temp.last_post(pg_temp.dm('test-ask-29', (select dave from ids), (select anna from ids))),
  (select dave from ids) || '|Welcome!',
  'the welcome message is posted by the approving admin in their chat'
);
reset role;
select is(
  (select last_read_seq from public.chat_members where chat_id = pg_temp.dm('test-ask-29', (select dave from ids), (select anna from ids)) and user_id = (select dave from ids)),
  2::bigint,
  'the admin''s own welcome counts as read'
);
select is((select count(*)::integer from private.applicant_notices where user_id = (select anna from ids)), 1, 'the email was recorded once');
select is(
  (select state from public.members where user_id = (select anna from ids)),
  'approved',
  'Anna is approved'
);

-- Without a welcome message nothing is posted ----------------------------------------------------
update public.communities set welcome_message = null where id = pg_temp.c('test-ask-29');
set local role authenticated;
select pg_temp.as_user(erik) from ids;
select public.save_application(pg_temp.c('test-ask-29'), '{"message": "Hi"}');
select public.send_application(pg_temp.c('test-ask-29'));
select pg_temp.as_user(dave) from ids;
select public.decide_application((select id from public.applications where user_id = (select erik from ids)), 'approved');
select is(pg_temp.dm('test-ask-29', (select dave from ids), (select erik from ids)), null, 'no message, no new chat');

-- Direct join: No-reply posts it ---------------------------------------------------------------------
select pg_temp.as_user(bert) from ids;
select public.save_application(pg_temp.c('test-open-29'), '{"message": "Hej"}');
select is(public.send_application(pg_temp.c('test-open-29')) ->> 'state', 'approved', 'with direct join, Bert is approved at once');
reset role;
select is(
  pg_temp.last_post(pg_temp.dm('test-open-29', (select noreply from ids), (select bert from ids))),
  (select noreply from ids) || '|Hej och välkommen',
  'and No-reply posts the welcome message'
);

-- The address /terms is kept for WordPress -----------------------------------------------------------
select ok(private.reserved_slug('terms'), 'no community can take /terms');

select * from finish();
rollback;
