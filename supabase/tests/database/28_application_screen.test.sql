begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

-- Fixtures: an own test site, so no dev data is touched -----------------------------------------
-- Community 'ask' asks for a text, an image and real names; 'open' is direct join (asks for a text).
create temp table ids as select
  'test28'::text as site,
  'a2800000-0000-4000-8000-00000000000a'::uuid as anna, -- applicant in 'ask'
  'a2800000-0000-4000-8000-00000000000b'::uuid as bert, -- applicant in 'open'
  'a2800000-0000-4000-8000-00000000000c'::uuid as carl, -- approved member of 'ask'
  'a2800000-0000-4000-8000-00000000000d'::uuid as dave, -- community admin of 'ask'
  'f2800000-0000-4000-8000-000000000001'::uuid as f1,
  'f2800000-0000-4000-8000-000000000002'::uuid as f2,
  'f2800000-0000-4000-8000-000000000003'::uuid as f3;
grant select on ids to anon, authenticated;

insert into public.communities (site, slug, name, headline, privacy_version, require_app_text, require_app_image, require_app_names)
select site, 'test-ask-28', 'Test Ask 28', '', 'test', true, true, true from ids;
insert into public.communities (site, slug, name, headline, privacy_version, require_app_text, require_app_image, require_app_names, direct_join)
select site, 'test-open-28', 'Test Open 28', '', 'test', true, false, false, true from ids;
insert into public.community_options (community_id, list, label, position)
select id, 'status', '{"en": "Rider"}', 0 from public.communities where site = 'test28';

create function pg_temp.c(p_slug text) returns uuid language sql as $$
  select id from public.communities where site = 'test28' and slug = p_slug
$$;
create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
-- A photo as the phone sends it, for a file uploaded into the caller's own folder.
create function pg_temp.photo(p_owner uuid, p_file uuid) returns jsonb language sql as $$
  select jsonb_build_object(
    'path', pg_temp.c('test-ask-28') || '/' || p_owner || '/' || p_file || '.webp',
    'thumb_path', pg_temp.c('test-ask-28') || '/' || p_owner || '/' || p_file || '_t.webp',
    'width', 10, 'height', 10, 'taken_in_app', true
  )
$$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select u.id, u.name || '28@test.invalid', now(),
  jsonb_build_object('community_id', pg_temp.c(u.slug), 'username', 'Test ' || u.name, 'consents', '{"privacy": "test"}'::jsonb)
from ids cross join lateral (values
  (ids.anna, 'anna', 'test-ask-28'), (ids.bert, 'bert', 'test-open-28'), (ids.carl, 'carl', 'test-ask-28'), (ids.dave, 'dave', 'test-ask-28')
) as u (id, name, slug);
update public.members set state = 'approved' where user_id = (select carl from ids);
update public.members set state = 'approved', role = 'admin' where user_id = (select dave from ids);
update public.members m set status_id = o.id
from public.community_options o
where o.community_id = m.community_id and m.user_id = (select bert from ids);

insert into storage.objects (bucket_id, name)
select 'private', pg_temp.c('test-ask-28') || '/' || ids.anna || '/' || f.file || s.suffix
from ids cross join lateral (values (ids.f1), (ids.f2), (ids.f3)) as f (file)
cross join (values ('.webp'), ('_t.webp')) as s (suffix);

-- Who may save ----------------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select public.save_application(pg_temp.c('test-ask-28'), '{"message": "Hi"}') $$, '42501', null, 'anon cannot save an application');
set local role authenticated;
select pg_temp.as_user(carl) from ids;
select throws_ok($$ select public.save_application(pg_temp.c('test-ask-28'), '{"message": "Hi"}') $$, '42501', null, 'an approved member has no application to save');
select throws_ok($$ select * from public.application_drafts $$, '42501', null, 'drafts are not readable directly');

-- Anna's draft ----------------------------------------------------------------------------------
select pg_temp.as_user(anna) from ids;
select throws_ok($$ select public.save_application(pg_temp.c('test-ask-28'), '{"photo": "x"}') $$, '22023', null, 'a photo must be an object or null');
select throws_ok($$ select public.save_application(pg_temp.c('test-ask-28'), jsonb_build_object('message', repeat('x', 4001))) $$, '23514', null, 'a text over 4000 characters is refused');
select is(public.save_application(pg_temp.c('test-ask-28'), '{"message": "  Hello  "}'), '{"files": []}'::jsonb, 'the message is saved as a draft');
select is(public.application_screen(pg_temp.c('test-ask-28')) ->> 'message', 'Hello', 'the screen shows the draft, trimmed');
select is(public.application_screen(pg_temp.c('test-ask-28')) -> 'sent', 'false'::jsonb, 'not sent yet');
select is(
  public.send_application(pg_temp.c('test-ask-28')) - 'files',
  '{"sent": false, "state": "profile", "profile_complete": false, "application_complete": false}'::jsonb,
  'an incomplete application is not sent (no Status, no image or names)'
);
select is(
  public.save_application(pg_temp.c('test-ask-28'), jsonb_build_object('photo', pg_temp.photo((select anna from ids), (select f1 from ids)), 'real_name_1', 'Anna A', 'real_name_2', '')),
  '{"files": []}'::jsonb,
  'the image and names are added; the message stays'
);
select is(
  jsonb_array_length(public.save_application(pg_temp.c('test-ask-28'), jsonb_build_object('photo', pg_temp.photo((select anna from ids), (select f2 from ids)))) -> 'files'),
  2,
  'a new image replaces the old one, whose two files are returned for deletion'
);
select is(public.application_screen(pg_temp.c('test-ask-28')) #>> '{photo,path}', pg_temp.c('test-ask-28') || '/' || (select anna from ids) || '/' || (select f2 from ids) || '.webp', 'the screen shows the new image');
select is(
  public.send_application(pg_temp.c('test-ask-28')) - 'files',
  '{"sent": false, "state": "profile", "profile_complete": false, "application_complete": true}'::jsonb,
  'a complete application waits for the profile''s Status'
);

-- Anna picks her Status: Save profile sends it ---------------------------------------------------
reset role;
update public.members m set status_id = o.id from public.community_options o
where o.community_id = m.community_id and m.user_id = (select anna from ids);
set local role authenticated;
select is(
  public.send_application(pg_temp.c('test-ask-28')) - 'files',
  '{"sent": true, "state": "applied", "profile_complete": true, "application_complete": true}'::jsonb,
  'with the profile complete, the application is sent'
);
select is(public.application_screen(pg_temp.c('test-ask-28')) ->> 'status', 'pending', 'the screen shows the sent application, waiting');
select is(
  public.send_application(pg_temp.c('test-ask-28')) - 'files',
  '{"sent": false, "state": "applied", "profile_complete": true, "application_complete": true}'::jsonb,
  'saving the profile again sends nothing twice'
);

-- Editing after sending ------------------------------------------------------------------------
select throws_ok($$ select public.save_application(pg_temp.c('test-ask-28'), '{"message": ""}') $$, '23502', null, 'a sent application cannot lose a part the community asks for');
select lives_ok($$ select public.save_application(pg_temp.c('test-ask-28'), '{"message": "Hello again", "real_name_2": "Bo B"}') $$, 'the text and names stay editable');
select is(
  jsonb_array_length(public.save_application(pg_temp.c('test-ask-28'), jsonb_build_object('photo', pg_temp.photo((select anna from ids), (select f3 from ids)))) -> 'files'),
  2,
  'a retaken image replaces the sent one'
);
reset role;
select is(
  (select message || '|' || real_name_1 || '|' || real_name_2 || '|' || status from public.applications where user_id = (select anna from ids)),
  'Hello again|Anna A|Bo B|pending',
  'the admin sees the edited application, still pending'
);
select is((select count(*)::integer from public.application_drafts where user_id = (select anna from ids)), 0, 'the draft is gone once sent');
select is((select state from public.members where user_id = (select anna from ids)), 'applied', 'Anna is applied');
select is(
  (select count(*)::integer from public.photos where owner_id = (select anna from ids)),
  1,
  'only the current image is kept'
);

-- Direct join ------------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user(bert) from ids;
select lives_ok($$ select public.save_application(pg_temp.c('test-open-28'), '{"message": "Hej"}') $$, 'a direct-join draft is saved');
select is(
  public.send_application(pg_temp.c('test-open-28')) - 'files',
  '{"sent": true, "state": "approved", "profile_complete": true, "application_complete": true}'::jsonb,
  'with direct join, sending approves'
);

-- Community settings: texts 2-4 -----------------------------------------------------------------
select pg_temp.as_user(dave) from ids;
select lives_ok(
  $$ select public.save_community_settings(pg_temp.c('test-ask-28'), '{"application_text": "One", "require_app_image": true, "require_app_text": true,
     "require_app_names": true, "direct_join": false, "application_texts": ["Two", " ", "Four"]}') $$,
  'the community admin saves the four texts'
);
select throws_ok(
  $$ select public.save_community_settings(pg_temp.c('test-ask-28'), '{"application_text": "One", "require_app_image": true, "require_app_text": true,
     "require_app_names": true, "direct_join": false, "application_texts": ["Two"]}') $$,
  '22023', null, 'application_texts must be three texts'
);
select public.save_community_settings(pg_temp.c('test-ask-28'), '{"application_text": "One", "require_app_image": true, "require_app_text": true,
  "require_app_names": true, "direct_join": false}');
reset role;
select is(
  (select concat_ws('|', application_text, application_text_2, coalesce(application_text_3, '-'), application_text_4) from public.communities where id = pg_temp.c('test-ask-28')),
  'One|Two|-|Four',
  'saved trimmed, an empty text is none, and a save without the key (the older build) keeps them'
);

select * from finish();
rollback;
