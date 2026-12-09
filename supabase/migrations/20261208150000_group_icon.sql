-- Client feedback 261208: a group chat gets a picture, set by its group admin (or the community
-- admin) in "Edit group". Only adds: one nullable column, one helper, one storage policy, two
-- functions, and chat_list again with the same signature (the group's picture as its icon).

alter table public.chats
  add column icon_path text check (char_length(icon_path) <= 200);

-- The picture lives in the public `profile` bucket at {community}/groups/{chat}/{uuid}.webp, a path
-- never reused, so browsers cache it for a year. Not under a person's folder, so it stays when the
-- admin who uploaded it deletes their account. The old picture is removed by the server after a
-- save, using the path set_group_icon returns.
create function private.may_upload_group_icon(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  -- case: the uuid casts run only on a name the pattern has already checked.
  select case when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/groups/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}\.(webp|jpg)$'
    then private.can_manage_group(split_part(p_name, '/', 1)::uuid, split_part(p_name, '/', 3)::uuid) else false end
$$;

revoke execute on function private.may_upload_group_icon(text) from public, anon;
grant execute on function private.may_upload_group_icon(text) to authenticated;

create policy group_icon_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile' and private.may_upload_group_icon(name));

-- Sets (a file just uploaded to {community}/groups/{chat}/) or clears (null) the group's picture.
-- Its group admin or the community admin. Returns the replaced file's path, for the server to delete.
create function public.set_group_icon(p_community uuid, p_chat uuid, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_old text;
begin
  perform private.require_manage_group(p_community, p_chat);
  if p_path is not null and (
    p_path !~ ('^' || p_community || '/groups/' || p_chat || '/[0-9a-f-]{36}\.(webp|jpg)$')
    or not exists (select 1 from storage.objects where bucket_id = 'profile' and name = p_path)
  ) then
    raise exception 'group picture not found' using errcode = '22023';
  end if;
  select icon_path into v_old from public.chats where id = p_chat for update;
  update public.chats set icon_path = p_path where id = p_chat;
  return case when v_old is distinct from p_path then v_old end;
end
$$;

-- The group's picture for members of the community (the file itself is public anyway).
create function public.group_icon(p_community uuid, p_chat uuid) returns text
language sql stable security definer set search_path = '' as $$
  select c.icon_path from public.chats c
  where c.id = p_chat and c.community_id = p_community and c.kind = 'group'
    and (select private.is_approved(p_community))
$$;

revoke execute on function public.set_group_icon(uuid, uuid, text), public.group_icon(uuid, uuid) from public, anon;
grant execute on function public.set_group_icon(uuid, uuid, text), public.group_icon(uuid, uuid) to authenticated;

-- As in 20261024120000_history_preview.sql, plus the group's picture as the icon.
create or replace function public.chat_list(p_community uuid, p_limit integer default 50)
returns table (
  chat_id uuid, kind text, name text, other_user_id uuid, other_icon text,
  preview text, last_message_at timestamptz, unread bigint
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.kind, coalesce(c.name, o.username), o.user_id, coalesce(p.thumb_path, c.icon_path),
    case when c.last_seq > cm.visible_from_seq then c.last_message_preview end,
    case when c.last_seq > cm.visible_from_seq then coalesce(c.last_message_at, c.created_at) else greatest(cm.joined_at, c.created_at) end,
    greatest(c.last_seq - greatest(cm.last_read_seq, cm.visible_from_seq), 0)
  from public.members me
  join public.chat_members cm on cm.community_id = me.community_id and cm.user_id = me.user_id
  join public.chats c on c.id = cm.chat_id
  left join public.members o
    on c.kind = 'dm' and o.community_id = c.community_id
    and o.user_id = case when c.dm_user_a = me.user_id then c.dm_user_b else c.dm_user_a end
  left join public.photos p on p.id = o.photo_id
  where me.community_id = p_community and me.user_id = (select auth.uid()) and me.state = 'approved'
    and (c.kind = 'group' or c.last_seq > 0 or c.created_by = me.user_id)
  order by c.last_seq > greatest(cm.last_read_seq, cm.visible_from_seq) desc,
    case when c.last_seq > cm.visible_from_seq then coalesce(c.last_message_at, c.created_at) else greatest(cm.joined_at, c.created_at) end desc, c.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
$$;
