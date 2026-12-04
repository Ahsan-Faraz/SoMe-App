-- Step 26 (client feedback 261205): a group setting "Visible in group list". Such a group shows under
-- "Find new user/group" from the start, before anything is typed. Only adds: one column, one partial
-- index and one function; save_group and group_settings are replaced with the same arguments and result (the older build
-- sends no 'listed' key, so its saves keep the value).

alter table public.chats add column listed boolean not null default false;

-- The listed groups of a community, in name order: a small partial index, read straight in order.
create index chats_listed_groups on public.chats (community_id, lower(name), id)
  where kind = 'group' and listed and visible_in_search;

-- As in 20261117120000_feedback_261115.sql, plus one optional key: listed (boolean).
create or replace function public.save_group(p_community uuid, p_chat uuid, p_group jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.members;
  v_id uuid := p_chat;
  v_name text := private.text_of(p_group, 'name');
  v_labels jsonb := p_group -> 'state_labels';
  v_infos jsonb := p_group -> 'infos';
begin
  if jsonb_typeof(p_group) is distinct from 'object'
    or (v_labels is not null and jsonb_typeof(v_labels) <> 'array')
    or (v_infos is not null and jsonb_typeof(v_infos) <> 'array') then
    raise exception 'group must be an object' using errcode = '22023';
  end if;
  if v_name is null then
    raise exception 'a group needs a name' using errcode = '23502';
  end if;

  if v_id is null then
    select * into v_me from public.members
    where community_id = p_community and user_id = (select auth.uid()) and state = 'approved' and not is_system;
    if not found or not (v_me.role = 'admin' or v_me.can_create_groups) then
      raise exception 'only the community admin and members with group-create rights create groups' using errcode = '42501';
    end if;
    insert into public.chats (community_id, kind, name, created_by) values (p_community, 'group', v_name, v_me.user_id)
    returning id into v_id;
    insert into public.chat_members (chat_id, community_id, user_id, role) values (v_id, p_community, v_me.user_id, 'admin');
  else
    perform private.require_manage_group(p_community, v_id);
  end if;

  update public.chats
  set name = v_name,
      headline = private.text_of(p_group, 'headline'),
      application_text = private.text_of(p_group, 'application_text'),
      history = coalesce((p_group ->> 'history')::boolean, history),
      member_list = coalesce((p_group ->> 'member_list')::boolean, member_list),
      allow_posting = coalesce((p_group ->> 'allow_posting')::boolean, allow_posting),
      allow_commenting = coalesce((p_group ->> 'allow_commenting')::boolean, allow_commenting),
      allow_reactions = coalesce((p_group ->> 'allow_reactions')::boolean, allow_reactions),
      allow_post_editing = coalesce((p_group ->> 'allow_post_editing')::boolean, allow_post_editing),
      direct_join = coalesce((p_group ->> 'direct_join')::boolean, direct_join),
      calendar = coalesce((p_group ->> 'calendar')::boolean, calendar),
      visible_in_search = coalesce((p_group ->> 'visible_in_search')::boolean, visible_in_search),
      listed = coalesce((p_group ->> 'listed')::boolean, listed),
      require_app_image = coalesce((p_group ->> 'require_app_image')::boolean, require_app_image),
      require_app_text = coalesce((p_group ->> 'require_app_text')::boolean, require_app_text),
      require_app_names = coalesce((p_group ->> 'require_app_names')::boolean, require_app_names),
      keep_application_images = coalesce((p_group ->> 'keep_application_images')::boolean, keep_application_images),
      state_label_1 = nullif(btrim(v_labels ->> 0), ''),
      state_label_2 = nullif(btrim(v_labels ->> 1), ''),
      state_label_3 = nullif(btrim(v_labels ->> 2), '')
  where id = v_id;

  if v_infos is not null then
    delete from public.group_info_posts where chat_id = v_id;
    insert into public.group_info_posts (chat_id, community_id, n, headline, body)
    select v_id, p_community, i.n::smallint, btrim(i.info ->> 'headline'), coalesce(i.info ->> 'body', '')
    from jsonb_array_elements(v_infos) with ordinality as i (info, n)
    where i.n <= 3 and nullif(btrim(i.info ->> 'headline'), '') is not null;
  end if;
  return v_id;
end
$$;

-- "Find new user/group" before anything is typed: the community's listed groups the viewer is not in
-- (an approved member only), in name order, at most p_limit (50 at most). Hidden groups (not visible
-- in search) are never listed.
create function public.listed_groups(p_community uuid, p_limit integer default 50)
returns table (id uuid, name text, headline text)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.headline
  from public.members v
  join public.chats g on g.community_id = v.community_id and g.kind = 'group' and g.listed and g.visible_in_search
  where v.community_id = p_community and v.user_id = (select auth.uid()) and v.state = 'approved'
    and not exists (select 1 from public.chat_members cm where cm.chat_id = g.id and cm.user_id = v.user_id)
  order by lower(g.name), g.id
  limit least(greatest(p_limit, 1), 50)
$$;

revoke execute on function public.listed_groups(uuid, integer) from public, anon;
grant execute on function public.listed_groups(uuid, integer) to authenticated;

-- As in 20261117120000_feedback_261115.sql, plus 'listed' for the edit form.
create or replace function public.group_settings(p_community uuid, p_chat uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'headline', c.headline, 'application_text', c.application_text,
    'history', c.history, 'member_list', c.member_list, 'allow_posting', c.allow_posting,
    'allow_commenting', c.allow_commenting, 'allow_reactions', c.allow_reactions,
    'allow_post_editing', c.allow_post_editing, 'direct_join', c.direct_join, 'calendar', c.calendar,
    'visible_in_search', c.visible_in_search, 'require_app_image', c.require_app_image,
    'require_app_text', c.require_app_text, 'require_app_names', c.require_app_names,
    'keep_application_images', c.keep_application_images, 'listed', c.listed,
    'state_labels', jsonb_build_array(c.state_label_1, c.state_label_2, c.state_label_3),
    'infos', coalesce((
      select jsonb_agg(jsonb_build_object('n', i.n, 'headline', i.headline, 'body', i.body) order by i.n)
      from public.group_info_posts i where i.chat_id = c.id
    ), '[]')
  )
  from public.chats c
  where c.id = p_chat and c.community_id = p_community and c.kind = 'group'
    and private.can_manage_group(p_community, p_chat)
$$;
