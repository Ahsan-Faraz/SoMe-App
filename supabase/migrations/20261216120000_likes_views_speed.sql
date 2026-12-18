-- Client feedback 261214, speed: counting a popular profile's likes ran the block check once per
-- liker (private.blocked_pair), 47 ms for 3000 likes on every profile view and 91 ms on your own.
-- The block check is now one anti-join on public.blocks (its primary key and blocks_blocked), and
-- your own profile counts all and new likes in one pass. Same arguments and results; these
-- functions are new in 20261215120000_likes_views.sql, so no older build uses them.

-- Likes on a profile that its owner may see: from approved members with no block between them.
-- With p_since: (all, since p_since); without, the second is 0.
create function private.like_counts(p_community uuid, p_user uuid, p_since timestamptz default null)
returns table (likes integer, new_likes integer)
language sql stable security definer set search_path = '' as $$
  select count(*)::integer, (count(*) filter (where l.created_at > p_since))::integer
  from public.profile_likes l
  join public.members m on m.community_id = l.community_id and m.user_id = l.user_id and m.state = 'approved'
  where l.community_id = p_community and l.liked_user_id = p_user
    and not exists (
      select 1 from public.blocks b
      where b.community_id = p_community
        and ((b.blocker_id = l.user_id and b.blocked_id = p_user) or (b.blocker_id = p_user and b.blocked_id = l.user_id))
    )
$$;

create or replace function private.like_count(p_community uuid, p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select likes from private.like_counts(p_community, p_user)
$$;

create or replace function private.social_json(p_community uuid, p_viewer uuid, p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_own boolean := p_viewer = p_user;
  v_seen private.social_seen;
  v_counts record;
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
  select * into v_counts from private.like_counts(p_community, p_user, coalesce(v_seen.likes_seen_at, '-infinity'));
  return jsonb_build_object(
    'likes', v_counts.likes,
    'new_likes', v_counts.new_likes,
    'new_views', (
      select count(*)::integer
      from public.profile_views v
      join public.members m on m.community_id = v.community_id and m.user_id = v.viewer_id and m.state = 'approved'
      where v.community_id = p_community and v.viewed_id = p_user
        and v.viewed_at > coalesce(v_seen.views_seen_at, '-infinity')
        and not exists (
          select 1 from public.blocks b
          where b.community_id = p_community
            and ((b.blocker_id = v.viewer_id and b.blocked_id = p_user) or (b.blocker_id = p_user and b.blocked_id = v.viewer_id))
        )
    )
  );
end
$$;

revoke execute on function private.like_counts(uuid, uuid, timestamptz) from public, anon, authenticated;
