-- Feedback 261208: the community admin can make basic fields required too: Profile image, Age (a
-- birth date for every person of the Status), Country and District. A required basic field that is
-- shown must be filled before the application is sent, like a required builder field.
-- Only adds: a new column, a new function, and private.required_filled replaced in place.

alter table public.communities
  add column required_builtins text[] not null default '{}'
    check (required_builtins <@ array['photo', 'age', 'country', 'district']::text[]);

create function public.save_required_builtins(p_community uuid, p_keys text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_community_admin(p_community);
  if p_keys is null or not (p_keys <@ array['photo', 'age', 'country', 'district']::text[]) then
    raise exception 'required basic fields are photo, age, country and district' using errcode = '22023';
  end if;
  update public.communities
  set required_builtins = array(select distinct k from unnest(p_keys) as k order by k)
  where id = p_community;
end
$$;
revoke execute on function public.save_required_builtins(uuid, text[]) from public, anon;
grant execute on function public.save_required_builtins(uuid, text[]) to authenticated;

-- The Status, every required builder field of it, and (new) every required basic field the
-- community shows. Mirrors missingRequired (src/features/profiles/required.ts).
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
