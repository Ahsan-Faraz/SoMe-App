begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

-- Feedback 261208: a group picture set by the group's admins, and more than one admin per group.

create temp table ids as select
  (select id from public.communities where slug = 'biking-stockholm') as biking,
  'd0000000-0000-4000-8000-00000000340a'::uuid as ivan, -- community admin
  'd0000000-0000-4000-8000-00000000340b'::uuid as gina, -- the group's admin
  'd0000000-0000-4000-8000-00000000340c'::uuid as mark, -- member of the group
  'd0000000-0000-4000-8000-00000000340d'::uuid as anna, -- applicant to the community
  'd0000000-0000-4000-8000-0000000034a1'::uuid as grp;
grant select on ids to anon, authenticated;

update public.communities set privacy_version = 'test';
insert into auth.users (id, email, raw_user_meta_data)
select u.id, u.name || '@test.invalid',
  jsonb_build_object('community_id', ids.biking, 'username', 'Test ' || u.name, 'consents', '{"privacy": "test", "age_18": true}'::jsonb)
from ids cross join lateral (values (ids.ivan, 'ivan34'), (ids.gina, 'gina34'), (ids.mark, 'mark34'), (ids.anna, 'anna34')) as u (id, name);
update public.members set state = 'approved' where user_id in (select ivan from ids union all select gina from ids union all select mark from ids);
update public.members set role = 'admin' where user_id = (select ivan from ids);

insert into public.chats (id, community_id, kind, name, created_by) select grp, biking, 'group', 'Test 34 Riders', gina from ids;
insert into public.chat_members (chat_id, community_id, user_id, role)
select ids.grp, ids.biking, m.id, m.role from ids cross join lateral (values (ids.gina, 'admin'), (ids.mark, 'member')) as m (id, role);

create function pg_temp.as_user(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.icon_path(p_n integer) returns text language sql stable as $$
  select biking || '/groups/' || grp || '/34000000-0000-4000-8000-00000000000' || p_n || '.webp' from ids
$$;
create function pg_temp.role_of(p_user uuid) returns text language sql stable security definer as $$
  select role from public.chat_members where chat_id = (select grp from ids) and user_id = p_user
$$;
grant execute on function pg_temp.as_user(uuid), pg_temp.icon_path(integer), pg_temp.role_of(uuid) to authenticated;

insert into storage.objects (bucket_id, name) values ('profile', pg_temp.icon_path(1)), ('profile', pg_temp.icon_path(2));

-- Group picture ----------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user((select gina from ids));
select is(private.may_upload_group_icon(pg_temp.icon_path(3)), true, 'the group admin may upload to the group''s folder');
select is(private.may_upload_group_icon((select biking || '/groups/' || grp || '/x.webp' from ids)), false, 'only a uuid file name');
select throws_ok($$ select public.set_group_icon((select biking from ids), (select grp from ids), pg_temp.icon_path(3)) $$, '22023', null, 'a file that was never uploaded is refused');
select is(public.set_group_icon((select biking from ids), (select grp from ids), pg_temp.icon_path(1)), null, 'the group admin sets the picture');
select is(public.set_group_icon((select biking from ids), (select grp from ids), pg_temp.icon_path(2)), pg_temp.icon_path(1), 'a new picture returns the old file to delete');

select pg_temp.as_user((select mark from ids));
select is(private.may_upload_group_icon(pg_temp.icon_path(3)), false, 'a member may not upload there');
select throws_ok($$ select public.set_group_icon((select biking from ids), (select grp from ids), null) $$, '42501', null, 'a member cannot change the picture');
select is(public.group_icon((select biking from ids), (select grp from ids)), pg_temp.icon_path(2), 'members read the picture');
select is((select other_icon from public.chat_list((select biking from ids)) where chat_id = (select grp from ids)), pg_temp.icon_path(2), 'the chat list shows the group''s picture');

-- Several admins ---------------------------------------------------------------------------------
select pg_temp.as_user((select gina from ids));
select throws_ok($$ select public.set_group_admin_role((select biking from ids), (select grp from ids), (select mark from ids), true) $$, '42501', null, 'only the community admin picks admins');

select pg_temp.as_user((select ivan from ids));
select public.set_group_admin_role((select biking from ids), (select grp from ids), (select mark from ids), true);
select is(array[pg_temp.role_of((select gina from ids)), pg_temp.role_of((select mark from ids))], array['admin', 'admin'], 'a second admin; the first stays admin');
select public.set_group_admin_role((select biking from ids), (select grp from ids), (select gina from ids), false);
select is(pg_temp.role_of((select gina from ids)), 'member', 'an admin role is taken away; they stay in the group');
select throws_ok($$ select public.set_group_admin_role((select biking from ids), (select grp from ids), (select mark from ids), false) $$, '55000', null, 'the last admin keeps the role');
select throws_ok($$ select public.set_group_admin_role((select biking from ids), (select grp from ids), (select anna from ids), true) $$, '22023', null, 'only a community member can be made admin');
select public.set_group_admin_role((select biking from ids), (select grp from ids), (select ivan from ids), true);
select is(pg_temp.role_of((select ivan from ids)), 'admin', 'making someone admin adds them to the group');

select pg_temp.as_user((select gina from ids));
select throws_ok($$ select public.set_group_icon((select biking from ids), (select grp from ids), null) $$, '42501', null, 'a former admin cannot change the picture');

select * from finish();
rollback;
