-- Client feedback 3 Dec 2026: a new community had no members, so the platform admin could not
-- appoint its first admin (set_community_admin needs an existing account's username). Now the
-- platform admin names the admin by the email of a login on the community's site, plus a username
-- for that person in the community. Only adds: two public functions and one private helper.
-- create_community and set_community_admin stay as they are for the older build.

-- Make the login behind p_email (on the community's site) an approved admin of the community.
-- No account there yet: one is made with p_username (the platform admin's appointment stands in
-- for the application, so there are no consents to record). An account already there keeps its
-- username (fixed after sign-up, D19) and is promoted as set_community_admin does; its pending
-- applications are approved and their media paths returned for Storage cleanup. A rejected or
-- removed account is refused: whether they may come back is still the client's call.
-- Errors: P0002 no confirmed login with that email on this site, 23502 username needed,
-- 23505 username taken, 23514 username not allowed, 22023 no such community, 42501 refused.
create function private.appoint_admin(p_community uuid, p_email text, p_username text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_site text;
  v_user uuid;
  v_state text;
  v_username text := nullif(btrim(p_username), '');
  v_app uuid;
  v_files text[] := '{}';
begin
  -- Two key lookups: the community by its primary key, the login by logins_site_email_uq.
  select site into v_site from public.communities where id = p_community;
  if v_site is null then
    raise exception 'no such community' using errcode = '22023';
  end if;
  select l.user_id into v_user
  from public.logins l
  join auth.users u on u.id = l.user_id
  where l.site = v_site and l.email = lower(btrim(p_email)) and u.email_confirmed_at is not null;
  if v_user is null then
    raise exception 'no login with that email on this site' using errcode = 'P0002';
  end if;

  select m.state into v_state from public.members m
  where m.community_id = p_community and m.user_id = v_user and not m.is_system
  for update;

  if v_state is null then
    if v_username is null then
      raise exception 'a username is needed' using errcode = '23502';
    end if;
    insert into public.members (community_id, user_id, username, role, state)
    values (p_community, v_user, v_username, 'admin', 'approved');
    return v_files;
  end if;

  if v_state in ('rejected', 'removed') then
    raise exception 'this account was rejected or removed' using errcode = '42501';
  end if;

  update public.members set role = 'admin', state = 'approved' where community_id = p_community and user_id = v_user;
  for v_app in
    update public.applications set status = 'approved', decided_by = (select auth.uid()), decided_at = now()
    where community_id = p_community and user_id = v_user and chat_id is null and status in ('pending', 'later')
    returning id
  loop
    v_files := v_files || private.drop_application_media(v_app);
  end loop;
  return v_files;
end
$$;

-- /platform "Make admin" by email: for any community, including one that has no members yet.
create function public.add_community_admin(p_community uuid, p_email text, p_username text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_platform_admin();
  return jsonb_build_object('files', to_jsonb(private.appoint_admin(p_community, p_email, p_username)));
end
$$;

-- /platform "Create community": the community and its first admin in one transaction, so a wrong
-- email leaves no community without an admin behind (and the address stays free).
create function public.create_community_with_admin(
  p_site text, p_slug text, p_name text, p_headline text, p_admin_email text, p_admin_username text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := public.create_community(p_site, p_slug, p_name, p_headline);
begin
  if nullif(btrim(p_admin_username), '') is null then
    raise exception 'a username is needed' using errcode = '23502';
  end if;
  perform private.appoint_admin(v_id, p_admin_email, p_admin_username);
  return v_id;
end
$$;

revoke execute on function private.appoint_admin(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.add_community_admin(uuid, text, text),
  public.create_community_with_admin(text, text, text, text, text, text) from public, anon;
grant execute on function public.add_community_admin(uuid, text, text),
  public.create_community_with_admin(text, text, text, text, text, text) to authenticated;
