-- Feedback 261208: every group admin gets the shield in Chats, with "Group applications": the groups
-- they are admin of that have open applications, each opening that group's applications list.
-- Only adds a function.

create function public.my_admin_groups(p_community uuid)
returns table (chat_id uuid, name text, open_applications integer)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name,
    (select count(*)::integer from public.applications a
     where a.community_id = p_community and a.chat_id = c.id and a.status in ('pending', 'later'))
  from public.chat_members cm
  join public.chats c on c.community_id = cm.community_id and c.id = cm.chat_id and c.kind = 'group'
  join public.members m on m.community_id = cm.community_id and m.user_id = cm.user_id and m.state = 'approved'
  where cm.community_id = p_community and cm.user_id = (select auth.uid()) and cm.role = 'admin'
  order by 3 desc, c.name, c.id
  limit 200
$$;
revoke execute on function public.my_admin_groups(uuid) from public, anon;
grant execute on function public.my_admin_groups(uuid) to authenticated;
