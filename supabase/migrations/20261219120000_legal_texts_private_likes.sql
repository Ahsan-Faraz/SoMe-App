-- Client feedback 261219.
-- 1. Terms of use and privacy terms per community, written by its admin on the "Terms and privacy"
--    screen (Markdown). Empty = as before: the WordPress or built-in terms, the built-in privacy terms.
-- 2. Nobody else learns how many likes you have: 'likes' is only sent for your own profile.
-- Live-safe: two new nullable columns, a new function, and one function replaced with the same arguments.
-- The older build shows "Likes: 0" on other people's profiles until the new one is deployed.

alter table public.communities
  add column terms_text text check (char_length(terms_text) between 1 and 30000),
  add column privacy_text text check (char_length(privacy_text) between 1 and 30000);

-- p_terms, p_privacy: the whole texts; '' = back to the default one. A changed privacy text gets a new
-- privacy_version, so whoever is signing up at that moment has to read and agree to the new one.
create function public.save_legal_texts(p_community uuid, p_terms text, p_privacy text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_terms text := nullif(btrim(p_terms, E' \t\r\n'), '');
  v_privacy text := nullif(btrim(p_privacy, E' \t\r\n'), '');
begin
  perform private.require_community_admin(p_community);
  if p_terms is null or p_privacy is null then
    raise exception 'texts are incomplete' using errcode = '22023';
  end if;
  if char_length(v_terms) > 30000 or char_length(v_privacy) > 30000 then
    raise exception 'a text is at most 30000 characters' using errcode = '22001';
  end if;
  update public.communities
  set terms_text = v_terms,
      privacy_version = case
        when privacy_text is distinct from v_privacy then to_char(clock_timestamp() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS.US')
        else privacy_version
      end,
      privacy_text = v_privacy
  where id = p_community;
end
$$;
revoke all on function public.save_legal_texts(uuid, text, text) from public, anon;
grant execute on function public.save_legal_texts(uuid, text, text) to authenticated;

-- As in 20261218120000_view_totals.sql, without 'likes' for other people's profiles.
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
