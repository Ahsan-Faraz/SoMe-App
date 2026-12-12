-- Client feedback 261212. Only adds: two new functions, a wider check and two functions replaced in
-- place with the same arguments and result (the older live build keeps working).
--
-- 1. The chat list past its first 50 (High prio): chat_list returns at most 100 chats, unread first.
--    Someone with many unread chats (a platform or community admin with an admin chat per applicant)
--    never saw a read group further down, e.g. a new group with only their own post, and the search
--    only looked through what was loaded. chat_list_page takes an offset and a name search, so the
--    app loads more on scroll and searches all of them. chat_list stays for the older build.
-- 2. Profiles sorted by latest activity (Last activity, members.last_login_at), newest first:
--    search_profiles_active, the same filter as search_profiles with a different order and keyset.
--    search_profiles stays for the older build (move it to supabase/deferred later).
-- 3. "Looking for" can be required before applying, like Profile image, Age, Country and District.

-- 1. -----------------------------------------------------------------------------------------------

-- As chat_list (20261208150000_group_icon.sql), plus p_offset and p_query (a part of the chat's name,
-- or the other person's username for a DM). Same order: unread first, then newest activity.
create function public.chat_list_page(p_community uuid, p_limit integer default 50, p_offset integer default 0, p_query text default null)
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
    and (nullif(btrim(p_query), '') is null or lower(coalesce(c.name, o.username)) like private.like_pattern(p_query))
  order by c.last_seq > greatest(cm.last_read_seq, cm.visible_from_seq) desc,
    case when c.last_seq > cm.visible_from_seq then coalesce(c.last_message_at, c.created_at) else greatest(cm.joined_at, c.created_at) end desc, c.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0)
$$;
revoke execute on function public.chat_list_page(uuid, integer, integer, text) from public, anon;
grant execute on function public.chat_list_page(uuid, integer, integer, text) to authenticated;

-- 3. -----------------------------------------------------------------------------------------------

alter table public.communities drop constraint communities_required_builtins_check;
alter table public.communities add constraint communities_required_builtins_check
  check (required_builtins <@ array['photo', 'lookingFor', 'age', 'country', 'district']::text[]);

create or replace function public.save_required_builtins(p_community uuid, p_keys text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_community_admin(p_community);
  if p_keys is null or not (p_keys <@ array['photo', 'lookingFor', 'age', 'country', 'district']::text[]) then
    raise exception 'required basic fields are photo, lookingFor, age, country and district' using errcode = '22023';
  end if;
  update public.communities
  set required_builtins = array(select distinct k from unnest(p_keys) as k order by k)
  where id = p_community;
end
$$;

-- As in 20261208130000_required_basics.sql, plus Looking for (at least one choice).
create or replace function private.required_filled(p_community uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select m.status_id is not null and not exists (
    select 1
    from public.profile_fields f
    cross join lateral (
      select null::uuid as substatus_id, 0::smallint as n
      union
      select substatus_id, n from private.status_people(m.status_id) where n > 0
    ) as p
    where f.community_id = p_community and f.required
      and private.field_applies(f, m.status_id, p.substatus_id, p.n)
      and not exists (select 1 from public.profile_values v where v.field_id = f.id and v.user_id = p_user and v.substatus_id is not distinct from p.substatus_id and v.n = p.n)
      and not exists (select 1 from public.profile_value_options v where v.field_id = f.id and v.user_id = p_user and v.substatus_id is not distinct from p.substatus_id and v.n = p.n)
  )
    and (not (c.show_photo and 'photo' = any(c.required_builtins)) or m.photo_id is not null)
    and (not (c.show_looking_for and 'lookingFor' = any(c.required_builtins)) or cardinality(m.looking_for) > 0)
    and (not (c.show_country and 'country' = any(c.required_builtins)) or m.country_id is not null)
    and (not (c.show_district and 'district' = any(c.required_builtins)) or m.district_id is not null)
    and (not (c.show_age and 'age' = any(c.required_builtins)) or not exists (
      select 1 from private.status_people(m.status_id) as s
      where not exists (
        select 1 from public.profile_people pp
        where pp.community_id = p_community and pp.user_id = p_user and pp.birth_date is not null
          and pp.substatus_id is not distinct from s.substatus_id and pp.n = s.n
      )
    ))
  from public.members m
  join public.communities c on c.id = m.community_id
  where m.community_id = p_community and m.user_id = p_user
$$;

-- 2. -----------------------------------------------------------------------------------------------

-- As search_profiles (20261208120000_filter_per_person.sql), newest activity first: members who never
-- logged in last. active_at is the keyset for the next page (-infinity for those).
create function public.search_profiles_active(p_community uuid, p_limit integer default 30, p_after_active timestamptz default null, p_after_user uuid default null)
returns table (
  user_id uuid, username text, status_id uuid, country_id uuid, district_id uuid, place text, ages integer[], score smallint,
  looking_for uuid[], photo_thumb text, photo_taken_in_app boolean, stars smallint, answers jsonb, active_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  with f as materialized (
    select v.user_id as viewer, c.show_visibility, c.show_district, c.show_place,
      private.like_pattern(v.search_filter ->> 'text') as text,
      array(select x::uuid from jsonb_array_elements_text(v.search_filter -> 'statuses') as x) as statuses,
      case when c.show_looking_for then array(select x::uuid from jsonb_array_elements_text(v.search_filter -> 'looking_for') as x) else '{}' end as looking_for,
      case when c.show_district then array(select x::uuid from jsonb_array_elements_text(v.search_filter -> 'districts') as x) else '{}' end as districts,
      case when c.show_place then private.like_pattern(v.search_filter ->> 'place') end as place,
      -- age >= min: born on or before today minus min years; age <= max: born after today minus max + 1.
      case when c.show_age then (current_date - make_interval(years => (v.search_filter ->> 'age_min')::integer))::date end as born_by,
      case when c.show_age then (current_date - make_interval(years => (v.search_filter ->> 'age_max')::integer + 1))::date end as born_after,
      case when c.show_score then (v.search_filter ->> 'score_min')::smallint end as score_min,
      (v.search_filter ->> 'stars_min')::smallint as stars_min,
      (v.search_filter ->> 'stars_max')::smallint as stars_max
    from public.members v
    join public.communities c on c.id = v.community_id
    where v.community_id = p_community and v.user_id = (select auth.uid()) and v.state = 'approved'
  ),
  -- People in a block with you, either way: checked as one hashed set, whatever the planner expects.
  hidden as materialized (
    select b.blocked_id as id from f join public.blocks b on b.community_id = p_community and b.blocker_id = f.viewer
    union all
    select b.blocker_id from f join public.blocks b on b.community_id = p_community and b.blocked_id = f.viewer
  ),
  -- Districts whose name contains the text, in any language.
  text_districts as materialized (
    select o.id
    from f join public.community_options o on o.community_id = p_community and o.list = 'district'
    where f.text is not null and f.show_district
      and exists (select 1 from jsonb_each_text(o.label) as l where lower(l.value) like f.text)
  ),
  text_fields as materialized (
    select k.id, k.for_statuses, k.for_substatuses
    from f join public.profile_fields k on k.community_id = p_community
    where f.text is not null and k.searchable and k.active and k.kind in ('short_text', 'long_text')
  ),
  -- A key is a field id, or 'field id:sub-status id' for that person's answer only (client feedback
  -- 261208: the filter's sections per sub-status).
  conds as materialized (
    select k.id, k.kind, k.for_statuses, k.for_substatuses,
      nullif(split_part(e.key, ':', 2), '')::uuid as only_substatus,
      private.like_pattern(e.value ->> 'text') as text,
      (e.value ->> 'yes')::boolean as yes,
      array(select x::uuid from jsonb_array_elements_text(e.value -> 'options') as x) as options,
      (e.value ->> 'min')::numeric as num_min, (e.value ->> 'max')::numeric as num_max,
      (e.value ->> 'from')::date as date_from, (e.value ->> 'to')::date as date_to
    from public.members v
    cross join lateral jsonb_each(v.search_filter -> 'fields') as e
    join public.profile_fields k on k.community_id = p_community and k.id = split_part(e.key, ':', 1)::uuid and k.searchable and k.active
    where v.community_id = p_community and v.user_id = (select auth.uid())
  ),
  -- The page first (ids only); the card's photo, stars and ages are added for its rows.
  page as materialized (
    select m.user_id, coalesce(m.last_login_at, '-infinity'::timestamptz) as active_at
    from public.members m
    cross join f
    where m.community_id = p_community and m.state = 'approved' and not m.is_system and m.user_id <> f.viewer
      and (m.visible_in_search or not f.show_visibility)
      and m.user_id not in (select id from hidden)
      and (cardinality(f.statuses) = 0 or m.status_id = any(f.statuses))
      and (cardinality(f.looking_for) = 0 or m.looking_for && f.looking_for)
      and (cardinality(f.districts) = 0 or m.district_id = any(f.districts))
      and (f.place is null or lower(m.place) like f.place)
      and (f.score_min is null or m.score >= f.score_min)
      and (f.stars_min is null and f.stars_max is null or coalesce((
        select n.stars from public.notes n where n.community_id = p_community and n.author_id = f.viewer and n.subject_id = m.user_id
      ), 0) between coalesce(f.stars_min, 0) and coalesce(f.stars_max, 5))
      and (f.born_by is null and f.born_after is null or exists (
        select 1 from public.profile_people pp
        where pp.community_id = p_community and pp.user_id = m.user_id
          and (f.born_by is null or pp.birth_date <= f.born_by)
          and (f.born_after is null or pp.birth_date > f.born_after)
          -- a person of the member's current Status (an admin may have changed it since)
          and case when pp.substatus_id is null then not exists (select 1 from public.status_slots s where s.status_id = m.status_id)
            else exists (select 1 from public.status_slots s where s.status_id = m.status_id and s.substatus_id = pp.substatus_id and pp.n <= s.count) end
      ))
      and (f.text is null
        or lower(m.username) like f.text
        or (f.show_place and lower(m.place) like f.text)
        or m.district_id in (select id from text_districts)
        or exists (
          select 1 from text_fields k
          join public.profile_values pv on pv.field_id = k.id and pv.user_id = m.user_id
          where lower(pv.value_text) like f.text
            and (k.for_statuses is null or m.status_id = any(k.for_statuses))
            and case when pv.substatus_id is null then k.for_substatuses is null
              else pv.substatus_id = any(k.for_substatuses)
                and exists (select 1 from public.status_slots s where s.status_id = m.status_id and s.substatus_id = pv.substatus_id and pv.n <= s.count) end
        ))
      -- every field filter has a matching answer
      and not exists (
        select 1 from conds k
        where not (
          (k.for_statuses is null or m.status_id = any(k.for_statuses))
          and case when k.kind in ('pick_one', 'pick_several') then exists (
              select 1 from public.profile_value_options pvo
              where pvo.field_id = k.id and pvo.user_id = m.user_id and pvo.option_id = any(k.options)
                and (k.only_substatus is null or pvo.substatus_id = k.only_substatus)
                and case when pvo.substatus_id is null then k.for_substatuses is null
                  else pvo.substatus_id = any(k.for_substatuses)
                    and exists (select 1 from public.status_slots s where s.status_id = m.status_id and s.substatus_id = pvo.substatus_id and pvo.n <= s.count) end
            )
            else exists (
              select 1 from public.profile_values pv
              where pv.field_id = k.id and pv.user_id = m.user_id
                and (k.only_substatus is null or pv.substatus_id = k.only_substatus)
                and (k.text is null or lower(pv.value_text) like k.text)
                and (k.yes is null or pv.value_bool = k.yes)
                and (k.num_min is null or pv.value_num >= k.num_min)
                and (k.num_max is null or pv.value_num <= k.num_max)
                and (k.date_from is null or pv.value_date >= k.date_from)
                and (k.date_to is null or pv.value_date <= k.date_to)
                and case when pv.substatus_id is null then k.for_substatuses is null
                  else pv.substatus_id = any(k.for_substatuses)
                    and exists (select 1 from public.status_slots s where s.status_id = m.status_id and s.substatus_id = pv.substatus_id and pv.n <= s.count) end
            ) end
        )
      )
      and (p_after_active is null or (coalesce(m.last_login_at, '-infinity'::timestamptz), m.user_id) < (p_after_active, p_after_user))
    order by coalesce(m.last_login_at, '-infinity'::timestamptz) desc, m.user_id desc
    limit least(greatest(p_limit, 1), 100)
  )
  select m.user_id, m.username, m.status_id, m.country_id, m.district_id, m.place,
    array(
      select extract(year from age(current_date, pp.birth_date))::integer
      from private.status_people(m.status_id) as s
      join public.profile_people pp
        on pp.community_id = p_community and pp.user_id = m.user_id
        and pp.substatus_id is not distinct from s.substatus_id and pp.n = s.n
      order by s.k
    ),
    m.score, m.looking_for, p.thumb_path, p.taken_in_app, n.stars,
    -- The answers of the fields marked "Shown on card", in the profile order: {f: field, k: kind, v: [...]}.
    -- Pick one/several: option ids, yes/no: booleans, the rest as text. Photo fields stay off the card.
    (
      select jsonb_agg(jsonb_build_object('f', a.field_id, 'k', a.kind, 'v', a.vals) order by a.position, a.field_id)
      from (
        select k.id as field_id, k.kind, k.position, jsonb_agg(v.val order by v.substatus_id nulls first, v.n, v.position) as vals
        from public.profile_fields k
        cross join lateral (
          select pv.substatus_id, pv.n, 0 as position,
            case when pv.value_bool is not null then to_jsonb(pv.value_bool) else to_jsonb(coalesce(pv.value_text, pv.value_num::text, pv.value_date::text)) end as val
          from public.profile_values pv
          where pv.field_id = k.id and pv.user_id = m.user_id and pv.value_photo_id is null
          union all
          select pvo.substatus_id, pvo.n, o.position, to_jsonb(pvo.option_id)
          from public.profile_value_options pvo
          join public.profile_field_options o on o.id = pvo.option_id
          where pvo.field_id = k.id and pvo.user_id = m.user_id
        ) as v
        where k.community_id = p_community and k.on_card and k.kind <> 'photo'
          and private.field_applies(k, m.status_id, v.substatus_id, v.n)
        group by k.id, k.kind, k.position
      ) as a
    ),
    g.active_at
  from page g
  join public.members m on m.community_id = p_community and m.user_id = g.user_id
  left join public.notes n on n.community_id = p_community and n.author_id = (select auth.uid()) and n.subject_id = m.user_id
  left join public.photos p on p.id = m.photo_id
  order by g.active_at desc, g.user_id desc
$$;

revoke execute on function public.search_profiles_active(uuid, integer, timestamptz, uuid) from public, anon;
grant execute on function public.search_profiles_active(uuid, integer, timestamptz, uuid) to authenticated;
