-- Client feedback 261218: "Views: 1234  👁 2 >" on your own profile shows all views ever, while the
-- visitors list keeps only the latest 30 people. A view is what record_profile_view records: at most
-- one per visitor every 5 minutes. One counter row per profile, so reading it costs one lookup.
-- Only adds: a new table, and two functions new in 20261215120000_likes_views.sql (no older build
-- uses them) replaced in place with the same arguments and results.

create table private.profile_view_totals (
  community_id uuid not null,
  user_id uuid not null,
  views bigint not null default 0 check (views >= 0),
  primary key (community_id, user_id),
  foreign key (community_id, user_id) references public.members on delete cascade
);
revoke all on private.profile_view_totals from public, anon, authenticated;

-- The views recorded so far: one per visitor.
insert into private.profile_view_totals (community_id, user_id, views)
select community_id, viewed_id, count(*) from public.profile_views group by community_id, viewed_id;

create or replace function public.record_profile_view(p_community uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows integer;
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
  get diagnostics v_rows = row_count;

  -- Counted only when the visit was recorded (a new visitor, or 5 minutes since their last one).
  if v_rows > 0 then
    insert into private.profile_view_totals as t (community_id, user_id, views)
    values (p_community, p_user, 1)
    on conflict (community_id, user_id) do update set views = t.views + 1;
  end if;
end
$$;

-- As in 20261216120000_likes_views_speed.sql, plus 'views' (all views ever) on your own profile.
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
    'views', coalesce((select views from private.profile_view_totals where community_id = p_community and user_id = p_user), 0),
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
