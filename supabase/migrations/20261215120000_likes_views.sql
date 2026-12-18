-- Client feedback 261214: likes and profile views. Only adds: two tables, one internal table, one
-- column and new functions (the older live build keeps working).
--
-- Likes: a member likes another member's profile, and can take it back. Two likes the other way
-- round make a match. Your own profile shows the total and how many are new since you last opened
-- your likes list; anyone else's shows the total only.
-- Views: one row per visitor and profile, moved to now on each visit (at most every 5 minutes), so
-- "+8" means 8 people since you last opened your visitors list, and the list is the latest 30 people.
-- Visits to your own profile never count. In swipe mode the app records a view only after a scroll.
-- A block between two people hides their likes and views from each other, like everything else (D13).
-- The community admin can rename the eight like texts in the profile builder (communities.like_texts).

-- ---------------------------------------------------------------------------------------------
-- Tables

create table public.profile_likes (
  community_id uuid not null,
  user_id uuid not null,        -- who likes
  liked_user_id uuid not null,  -- whose profile
  created_at timestamptz not null default now(),
  primary key (community_id, user_id, liked_user_id),
  check (user_id <> liked_user_id),
  foreign key (community_id, user_id) references public.members on delete cascade,
  foreign key (community_id, liked_user_id) references public.members on delete cascade
);
-- Your likes list and the count, newest first.
create index profile_likes_liked on public.profile_likes (community_id, liked_user_id, created_at desc);

create table public.profile_views (
  community_id uuid not null,
  viewed_id uuid not null,      -- whose profile
  viewer_id uuid not null,      -- who looked
  viewed_at timestamptz not null default now(),
  primary key (community_id, viewed_id, viewer_id),
  check (viewed_id <> viewer_id),
  foreign key (community_id, viewed_id) references public.members on delete cascade,
  foreign key (community_id, viewer_id) references public.members on delete cascade
);
-- Your visitors list and the new count, newest first.
create index profile_views_recent on public.profile_views (community_id, viewed_id, viewed_at desc);
-- The cascade when a visitor's account goes.
create index profile_views_viewer on public.profile_views (community_id, viewer_id);

-- Read and written only through the functions below.
alter table public.profile_likes enable row level security;
alter table public.profile_views enable row level security;
revoke all on public.profile_likes, public.profile_views from anon, authenticated;

-- When each member last opened their likes list and their visitors list: what counts as new.
create table private.social_seen (
  community_id uuid not null,
  user_id uuid not null,
  likes_seen_at timestamptz not null default '-infinity',
  views_seen_at timestamptz not null default '-infinity',
  primary key (community_id, user_id),
  foreign key (community_id, user_id) references public.members on delete cascade
);
revoke all on private.social_seen from public, anon, authenticated;

-- The profile builder's like texts; a missing key uses the app's default.
alter table public.communities
  add column like_texts jsonb not null default '{}'
    check (jsonb_typeof(like_texts) = 'object' and pg_column_size(like_texts) <= 4000);
grant select (like_texts) on public.communities to service_role; -- the cached builder

-- ---------------------------------------------------------------------------------------------
-- Helpers

-- An approved, non-system member of the community.
create function private.approved_person(p_community uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members
    where community_id = p_community and user_id = p_user and state = 'approved' and not is_system
  )
$$;

-- Likes on a profile that its owner may see: from approved members with no block between them.
create function private.like_count(p_community uuid, p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer
  from public.profile_likes l
  join public.members m on m.community_id = l.community_id and m.user_id = l.user_id and m.state = 'approved'
  where l.community_id = p_community and l.liked_user_id = p_user
    and not private.blocked_pair(p_community, l.user_id, p_user)
$$;

-- The like line and button of a profile, as the viewer sees it. Null when there is none to show:
-- the viewer or the profile is not an approved member, or a block stands between them.
-- new_likes and new_views: your own profile only.
create function private.social_json(p_community uuid, p_viewer uuid, p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_own boolean := p_viewer = p_user;
  v_seen private.social_seen;
begin
  if not private.approved_person(p_community, p_user) then
    return null;
  end if;
  if not v_own and (not private.approved_person(p_community, p_viewer) or private.blocked_pair(p_community, p_viewer, p_user)) then
    return null;
  end if;

  if not v_own then
    return jsonb_build_object(
      'likes', private.like_count(p_community, p_user),
      'i_like', exists (select 1 from public.profile_likes where community_id = p_community and user_id = p_viewer and liked_user_id = p_user),
      'likes_me', exists (select 1 from public.profile_likes where community_id = p_community and user_id = p_user and liked_user_id = p_viewer)
    );
  end if;

  select * into v_seen from private.social_seen where community_id = p_community and user_id = p_user;
  return jsonb_build_object(
    'likes', private.like_count(p_community, p_user),
    'new_likes', (
      select count(*)::integer
      from public.profile_likes l
      join public.members m on m.community_id = l.community_id and m.user_id = l.user_id and m.state = 'approved'
      where l.community_id = p_community and l.liked_user_id = p_user
        and l.created_at > coalesce(v_seen.likes_seen_at, '-infinity')
        and not private.blocked_pair(p_community, l.user_id, p_user)
    ),
    'new_views', (
      select count(*)::integer
      from public.profile_views v
      join public.members m on m.community_id = v.community_id and m.user_id = v.viewer_id and m.state = 'approved'
      where v.community_id = p_community and v.viewed_id = p_user
        and v.viewed_at > coalesce(v_seen.views_seen_at, '-infinity')
        and not private.blocked_pair(p_community, v.viewer_id, p_user)
    )
  );
end
$$;

-- ---------------------------------------------------------------------------------------------
-- What the app calls

-- The like line of a profile (yours or someone else's), or null when there is none to show.
create function public.profile_social(p_community uuid, p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.social_json(p_community, (select auth.uid()), p_user)
$$;

-- Like someone's profile (p_like true) or take the like back. Returns the like line afterwards.
create function public.set_like(p_community uuid, p_user uuid, p_like boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if p_like is null or p_user is null or p_user = v_uid
    or not private.approved_person(p_community, v_uid)
    or not private.approved_person(p_community, p_user)
    or private.blocked_pair(p_community, v_uid, p_user) then
    raise exception 'you cannot like this profile' using errcode = '42501';
  end if;

  if p_like then
    insert into public.profile_likes (community_id, user_id, liked_user_id)
    values (p_community, v_uid, p_user)
    on conflict do nothing;
  else
    delete from public.profile_likes
    where community_id = p_community and user_id = v_uid and liked_user_id = p_user;
  end if;
  return private.social_json(p_community, v_uid, p_user);
end
$$;

-- A visit to someone's profile. Your own, and people you may not see, are not recorded. A repeat
-- visit moves the row to now, at most every 5 minutes (one write, not one per page view).
create function public.record_profile_view(p_community uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if p_user is null or p_user = v_uid
    or not private.approved_person(p_community, v_uid)
    or not private.approved_person(p_community, p_user)
    or private.blocked_pair(p_community, v_uid, p_user) then
    return;
  end if;

  insert into public.profile_views as v (community_id, viewed_id, viewer_id)
  values (p_community, p_user, v_uid)
  on conflict (community_id, viewed_id, viewer_id) do update set viewed_at = now()
  where v.viewed_at < now() - interval '5 minutes';
end
$$;

-- You opened your likes list ('likes') or your visitors list ('views'): nothing in it is new any more.
create function public.mark_social_seen(p_community uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if p_kind is null or p_kind not in ('likes', 'views') then
    raise exception 'p_kind is likes or views' using errcode = '22023';
  end if;
  if not private.approved_person(p_community, v_uid) then
    return;
  end if;

  insert into private.social_seen as s (community_id, user_id, likes_seen_at, views_seen_at)
  values (
    p_community, v_uid,
    case when p_kind = 'likes' then now() else '-infinity' end,
    case when p_kind = 'views' then now() else '-infinity' end
  )
  on conflict (community_id, user_id) do update set
    likes_seen_at = case when p_kind = 'likes' then now() else s.likes_seen_at end,
    views_seen_at = case when p_kind = 'views' then now() else s.views_seen_at end;
end
$$;

-- Who liked your profile, newest first, with "Match!" where you liked them back. is_new: since you
-- last opened this list.
-- perf: the newest 200; add keyset paging if a profile ever passes that.
create function public.my_likes(p_community uuid)
returns table (user_id uuid, username text, icon text, liked_at timestamptz, match boolean, is_new boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.username, p.thumb_path, l.created_at,
    exists (select 1 from public.profile_likes back where back.community_id = l.community_id and back.user_id = l.liked_user_id and back.liked_user_id = l.user_id),
    l.created_at > coalesce(s.likes_seen_at, '-infinity')
  from public.profile_likes l
  join public.members me on me.community_id = l.community_id and me.user_id = l.liked_user_id and me.state = 'approved'
  join public.members m on m.community_id = l.community_id and m.user_id = l.user_id and m.state = 'approved'
  left join public.photos p on p.id = m.photo_id
  left join private.social_seen s on s.community_id = l.community_id and s.user_id = l.liked_user_id
  where l.community_id = p_community and l.liked_user_id = (select auth.uid())
    and not private.blocked_pair(p_community, l.user_id, l.liked_user_id)
  order by l.created_at desc, l.user_id
  limit 200
$$;

-- The latest 30 people who looked at your profile, newest first, with how you two like each other.
create function public.my_visitors(p_community uuid)
returns table (user_id uuid, username text, icon text, viewed_at timestamptz, i_like boolean, likes_me boolean, is_new boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.username, p.thumb_path, v.viewed_at,
    exists (select 1 from public.profile_likes l where l.community_id = v.community_id and l.user_id = v.viewed_id and l.liked_user_id = v.viewer_id),
    exists (select 1 from public.profile_likes l where l.community_id = v.community_id and l.user_id = v.viewer_id and l.liked_user_id = v.viewed_id),
    v.viewed_at > coalesce(s.views_seen_at, '-infinity')
  from public.profile_views v
  join public.members me on me.community_id = v.community_id and me.user_id = v.viewed_id and me.state = 'approved'
  join public.members m on m.community_id = v.community_id and m.user_id = v.viewer_id and m.state = 'approved'
  left join public.photos p on p.id = m.photo_id
  left join private.social_seen s on s.community_id = v.community_id and s.user_id = v.viewed_id
  where v.community_id = p_community and v.viewed_id = (select auth.uid())
    and not private.blocked_pair(p_community, v.viewer_id, v.viewed_id)
  order by v.viewed_at desc, v.viewer_id
  limit 30
$$;

-- Profile builder, "Like system": the eight texts. An empty text goes back to the app's default.
create function public.save_like_texts(p_community uuid, p_texts jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_value jsonb;
  v_clean jsonb := '{}';
begin
  perform private.require_community_admin(p_community);
  if p_texts is null or jsonb_typeof(p_texts) <> 'object' then
    raise exception 'p_texts is an object of texts' using errcode = '22023';
  end if;
  for v_key, v_value in select * from jsonb_each(p_texts) loop
    if v_key not in ('likeButton', 'likeBack', 'liked', 'match', 'likes', 'likedMe', 'iLiked', 'matchList')
      or jsonb_typeof(v_value) <> 'string' or char_length(v_value #>> '{}') > 40 then
      raise exception 'like texts: known keys, at most 40 characters each' using errcode = '22023';
    end if;
    if btrim(v_value #>> '{}') <> '' then
      v_clean := v_clean || jsonb_build_object(v_key, btrim(v_value #>> '{}'));
    end if;
  end loop;
  update public.communities set like_texts = v_clean where id = p_community;
end
$$;

-- ---------------------------------------------------------------------------------------------
-- Grants

revoke execute on function private.approved_person(uuid, uuid), private.like_count(uuid, uuid),
  private.social_json(uuid, uuid, uuid) from public, anon, authenticated;

revoke execute on function public.profile_social(uuid, uuid), public.set_like(uuid, uuid, boolean),
  public.record_profile_view(uuid, uuid), public.mark_social_seen(uuid, text), public.my_likes(uuid),
  public.my_visitors(uuid), public.save_like_texts(uuid, jsonb) from public, anon;
grant execute on function public.profile_social(uuid, uuid), public.set_like(uuid, uuid, boolean),
  public.record_profile_view(uuid, uuid), public.mark_social_seen(uuid, text), public.my_likes(uuid),
  public.my_visitors(uuid), public.save_like_texts(uuid, jsonb) to authenticated;
