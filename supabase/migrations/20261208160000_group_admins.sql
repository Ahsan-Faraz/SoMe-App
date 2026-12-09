-- Client feedback 261208: a group can have more than one admin. On "+" on a profile the community
-- admin makes a member one of the group's admins (the others stay admins), or takes that role
-- away again, but never from the group's last admin. Only adds a function: the old set_group_admin
-- (one admin per group, D10) stays for the older live build.

create function public.set_group_admin_role(p_community uuid, p_chat uuid, p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_community_admin(p_community);
  if p_admin is null
    or not exists (select 1 from public.chats where id = p_chat and community_id = p_community and kind = 'group')
    or not exists (select 1 from public.members where community_id = p_community and user_id = p_user and state = 'approved' and not is_system) then
    raise exception 'no such group or member' using errcode = '22023';
  end if;

  -- One group at a time: two admins taken away at once can't both see the other still there.
  perform 1 from public.chats where id = p_chat for update;

  if p_admin then
    perform private.add_group_member(p_community, p_chat, p_user);
    update public.chat_members set role = 'admin' where chat_id = p_chat and user_id = p_user;
    return;
  end if;

  if not exists (select 1 from public.chat_members where chat_id = p_chat and role = 'admin' and user_id <> p_user) then
    raise exception 'the last group admin stays admin' using errcode = '55000';
  end if;
  update public.chat_members set role = 'member' where chat_id = p_chat and user_id = p_user;
end
$$;

revoke execute on function public.set_group_admin_role(uuid, uuid, uuid, boolean) from public, anon;
grant execute on function public.set_group_admin_role(uuid, uuid, uuid, boolean) to authenticated;
