'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { startTransition, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type TouchEvent } from 'react'
import { Icon } from '@/components/ui/Icon'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { peopleOf, profileLayout } from '@/features/fields/schema'
import type { Builtins, Choice, FieldDef, LayoutItem, LikeTexts, StatusChoice } from '@/features/fields/types'
import { formatStamp } from '@/lib/format'
import { t } from '@/lib/i18n'
import { createClient } from '@/lib/supabase/browser'
import { CARDS_PAGE, toAnswers, type AnswerRows, type ProfileSearch } from '../cards'
import { filterCount, filterKey } from '../filter'
import { MAX_STARS } from '../options'
import { toProfilePhoto, type PhotoRow } from '../photo'
import { toSocial, type Social } from '../social'
import type { ProfileCard } from '../types'
import { useCardPages } from '../useCardPages'
import { ProfileActions } from './ProfileActions'
import { InfoRow } from './InfoRow'
import { LikeButton } from './LikeButton'
import { Fact, ProfileAnswers } from './ProfileAnswers'
import { ProfileImage } from './ProfileImage'

const SWIPE_PX = 60
// Load the next page this many profiles before the end.
const LOAD_AHEAD = 3
const headerButton = 'relative inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-hover'

// The main picture's date and Last activity come with the answers: the cards carry neither (client
// feedback 261214, 261219). lastLogin: '' while loading.
type Answers = ReturnType<typeof toAnswers> & { photoDate: string; lastLogin: string }
const noAnswers: Answers = { values: {}, photoValues: {}, photoDate: '', lastLogin: '' }

// The person shown. index: their place when they came up, for when they can't be found.
type At = { index: number; card: ProfileCard | null }
// Kept for this tab when a link on a profile is opened (notes, DM, albums).
type Place = { id: string; index: number; filter: string }

// A27 Browse profiles: one profile at a time through the saved filter (rated ones too), the same
// list as A5. Star a profile to rate it and move on; arrows (or swipe / ←→ keys) move without rating.
// The cards come in pages; each profile's answers load as it comes up (profile(), one call), the
// next one's ahead of time.
export function BrowseProfiles({
  community,
  search,
  total,
  statuses,
  substatuses,
  builtins,
  layout,
  fields,
  likeTexts,
}: {
  community: string
  search: ProfileSearch
  // Everyone the filter finds, also those not loaded yet.
  total: number
  // The community's profile builder (active fields only).
  statuses: readonly StatusChoice[]
  substatuses: readonly Choice[]
  builtins: Builtins
  layout: readonly LayoutItem[]
  fields: readonly FieldDef[]
  likeTexts: LikeTexts
}) {
  const router = useRouter()
  const shown = useRef(false)
  const { cards, done, loadMore } = useCardPages(search)
  // Stars given here. The cards keep the stars they had when the screen opened, so rating never
  // reshuffles the list.
  const [rated, setRated] = useState<Record<string, number>>({})
  const [answers, setAnswers] = useState<Record<string, Answers>>({})
  // Each profile's like button (client feedback 261218), loaded with its answers.
  const [socials, setSocials] = useState<Record<string, Social | null>>({})
  const requested = useRef(new Set<string>())
  // Profiles counted as viewed here: only after a scroll down, so skipping past one is not a view
  // (client feedback 261214).
  const viewed = useRef(new Set<string>())
  // Held by person, not by place in the list: back from their notes the list is read again, and it may
  // have another order, or leave them out (stars in the filter). They stay on screen until you move on
  // (client feedback 261219), unless they can't be seen any more (gone).
  const [at, setAt] = useState<At>({ index: 0, card: null })
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set())
  // Where to go after the phone dropped this page: the list starts over, and pages load until it is reached.
  const [target, setTarget] = useState<Place | null>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const self = `/${community}/profiles/swipe`
  const kinds = useMemo(() => new Map(fields.map((field) => [field.id, field.kind])), [fields])
  const retired = useMemo(() => new Set(fields.flatMap((field) => field.choices.filter((choice) => !choice.active).map((choice) => choice.id))), [fields])

  const list = useMemo(() => {
    const card = at.card
    if (!card || gone.has(card.id) || cards.some((item) => item.id === card.id)) return cards
    return [...cards.slice(0, at.index), card, ...cards.slice(at.index)]
  }, [at, cards, gone])
  // The cards load a page at a time, so their number is the total only once all are here (client feedback 261223).
  const count = done ? list.length : Math.max(total, list.length)
  const last = Math.max(list.length - 1, 0)
  const found = at.card ? list.findIndex((item) => item.id === at.card?.id) : -1
  const position = found >= 0 ? found : Math.min(at.index, last)
  const profile = list[position]
  const next = list[position + 1]
  const go = (by: number) => {
    const index = Math.min(Math.max(position + by, 0), last)
    setAt({ index, card: list[index] ?? null })
  }

  const placeKey = `browse-place:${community}`
  const filter = filterKey(search.filter)
  function remember(event: MouseEvent) {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null
    if (!profile || !link || link.closest('header')) return
    setAt({ index: position, card: profile })
    sessionStorage.setItem(placeKey, JSON.stringify({ id: profile.id, index: position, filter } satisfies Place))
  }

  // Your stars may have changed on the notes screen.
  const readStars = useEffectEvent(async () => {
    if (!profile) return
    const id = profile.id
    const { data, error } = await createClient().from('notes').select('stars').eq('community_id', search.communityId).eq('subject_id', id).maybeSingle()
    if (!error) setRated((current) => ({ ...current, [id]: data?.stars ?? 0 }))
  })

  // Shown again after the filter or a profile's notes (pages stay alive): reload, the profile on screen
  // too; a new filter starts over.
  useEffect(() => {
    if (shown.current) {
      requested.current.clear()
      router.refresh()
      void readStars()
    }
    shown.current = true
  }, [router])

  // Opened anew: back to the person whose link was opened last, if the filter is still the same.
  useLayoutEffect(() => {
    const saved = sessionStorage.getItem(placeKey)
    sessionStorage.removeItem(placeKey)
    if (!saved || shown.current) return
    const place = JSON.parse(saved) as Place
    if (place.filter === filter) setTarget(place)
  }, [filter, placeKey])

  useLayoutEffect(() => {
    if (!target) return
    const index = cards.findIndex((card) => card.id === target.id)
    if (index < 0 && !done && cards.length <= target.index + CARDS_PAGE) return void loadMore()
    const reached = index < 0 ? Math.min(target.index, Math.max(cards.length - 1, 0)) : index
    setAt({ index: reached, card: cards[reached] ?? null })
    setTarget(null)
  }, [cards, done, loadMore, target])

  useEffect(() => {
    if (!done && position >= list.length - LOAD_AHEAD) void loadMore()
  }, [list.length, done, loadMore, position])

  // This profile's answers and like button, and the next one's; each asked for once (a failed one
  // again on return). Both calls at the same time.
  useEffect(() => {
    for (const id of [profile?.id, next?.id]) {
      if (!id || requested.current.has(id)) continue
      requested.current.add(id)
      const supabase = createClient()
      void Promise.all([
        supabase.rpc('profile', { p_community: search.communityId, p_user: id }),
        supabase.rpc('profile_social', { p_community: search.communityId, p_user: id }),
      ]).then(([{ data, error }, social]) => {
        if (error || social.error) return void requested.current.delete(id)
        // Null when the profile can't be seen any more (hidden or blocked since the list loaded).
        const rows = data as unknown as (AnswerRows & { photo: PhotoRow | null; last_login_at: string | null }) | null
        if (!rows) setGone((current) => new Set(current).add(id))
        const photoDate = rows?.photo ? toProfilePhoto(rows.photo).date : ''
        const lastLogin = rows?.last_login_at ? formatStamp(rows.last_login_at) : '—'
        setAnswers((loaded) => ({ ...loaded, [id]: rows ? { ...toAnswers(rows, kinds, retired), photoDate, lastLogin } : noAnswers }))
        setSocials((loaded) => ({ ...loaded, [id]: toSocial(social.data) }))
      })
    }
  }, [kinds, retired, next?.id, profile?.id, search.communityId])

  // Desktop: ← and → move between profiles.
  const onArrow = useEffectEvent(go)
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      if (event.key === 'ArrowLeft') onArrow(-1)
      if (event.key === 'ArrowRight') onArrow(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // My stars (set_note): shown at once, taken back if the database refuses.
  function rate(score: number) {
    if (!profile) return
    const id = profile.id
    const before = rated[id]
    setRated((current) => ({ ...current, [id]: score }))
    go(1)
    void createClient()
      .rpc('set_note', { p_community: search.communityId, p_subject: id, p_note: { stars: score } })
      .then(({ error }) => {
        if (error) setRated((current) => ({ ...current, [id]: before ?? 0 }))
      })
  }

  function countView(id: string, scrolled: number) {
    if (scrolled <= 0 || viewed.current.has(id)) return
    viewed.current.add(id)
    void createClient().rpc('record_profile_view', { p_community: search.communityId, p_user: id }).then()
  }

  function onTouchEnd(event: TouchEvent) {
    const start = touch.current
    const end = event.changedTouches[0]
    touch.current = null
    if (!start || !end) return
    const dx = end.clientX - start.x
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(end.clientY - start.y) * 2) go(dx < 0 ? 1 : -1)
  }

  const active = filterCount(search.filter)
  const current = profile ? (rated[profile.id] ?? profile.stars) : 0
  const status = profile ? statuses.find((choice) => choice.id === profile.statusId) : undefined
  const answered = profile ? (answers[profile.id] ?? noAnswers) : noAnswers
  const social = profile ? socials[profile.id] : undefined

  // Saved from the phone, not the server action: that would reload the whole swipe screen.
  async function saveLike(id: string, like: boolean) {
    const { data, error } = await createClient().rpc('set_like', { p_community: search.communityId, p_user: id, p_like: like })
    if (error) return { error: t.likes.failed }
    const saved = toSocial(data)
    startTransition(() => setSocials((loaded) => ({ ...loaded, [id]: saved })))
  }

  return (
    // Not shown while it looks for its place, so the first profile does not flash by.
    <div className={`flex h-app w-full flex-col bg-canvas ${target ? 'invisible' : ''}`} onClickCapture={remember}>
      <ScreenHeader
        title={t.browse.title}
        backHref={`/${community}/profiles`}
        right={
          <Link href={`/${community}/profiles/filter?back=${encodeURIComponent(self)}`} aria-label={t.profiles.filter} title={t.profiles.filter} className={headerButton}>
            <Icon name="filter" />
            {active > 0 ? <span className="absolute top-1 right-1 grid size-4.5 place-items-center rounded-full bg-accent text-[11px] font-bold text-white">{active}</span> : null}
          </Link>
        }
      />
      {profile ? (
        <>
          {/* Keyed per profile: each one opens at the top. */}
          <main
            key={profile.id}
            className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
            onTouchStart={(event) => {
              const point = event.touches[0]
              touch.current = point ? { x: point.clientX, y: point.clientY } : null
            }}
            onTouchEnd={onTouchEnd}
            onScroll={(event) => countView(profile.id, event.currentTarget.scrollTop)}
          >
            <div className="mx-auto w-full max-w-2xl px-5 pb-8 sm:px-8">
              {/* As low as it can be, so the picture comes soon (client drawing 261219). */}
              <div className="flex h-9 items-center gap-2">
                <h2 className="min-w-0 truncate text-[20px] font-bold">{profile.username}</h2>
                <span className="shrink-0 text-[17px]">{profile.ages.join(' / ')}</span>
                <span className="flex-1 text-right text-[13px] text-muted tabular-nums">{t.browse.position(position + 1, count)}</span>
                <Link
                  href={`/${community}/profiles/${profile.id}/notes?back=${encodeURIComponent(self)}`}
                  aria-label={t.profiles.notes}
                  title={t.profiles.notes}
                  className="-mr-2 grid size-9 shrink-0 place-items-center rounded-full text-ink hover:bg-hover"
                >
                  <Icon name="star" className="size-6" />
                </Link>
              </div>
              <ProfileAnswers
                top={
                  <div className="mb-2">
                    <InfoRow
                      label={`${t.profiles.status}:`}
                      value={profile.status || '—'}
                      aside={builtins.score ? <InfoRow label={`${t.profiles.scoreShort}:`} value={profile.score} /> : null}
                    />
                    <InfoRow label={`${t.profiles.latestLogin}:`} value={answered.lastLogin} />
                  </div>
                }
                layout={profileLayout({ layout, fields, builtins, substatuses }, status)}
                nodes={{
                  // The full image sits next to its thumbnail: name.webp beside name_t.webp (private.insert_photo).
                  photo: (
                    <ProfileImage
                      photo={profile.photo ? { ...profile.photo, date: answered.photoDate, id: profile.id, src: profile.photo.src.replace(/_t\.(webp|jpg)$/, '.$1'), thumb: profile.photo.src } : null}
                      owner={null}
                      eager
                    />
                  ),
                  lookingFor: <Fact label={t.profiles.lookingFor} value={profile.lookingFor.join(', ') || '—'} />,
                  district: <Fact label={t.profiles.district} value={profile.district || '—'} />,
                  place: <Fact label={t.profiles.place} value={profile.place || '—'} />,
                }}
                // One age per person with a birth date, in the Status's order.
                ages={Object.fromEntries(peopleOf(status, substatuses).map((person, index) => [person.key, profile.ages[index] ?? null]))}
                values={answered.values}
                photoValues={answered.photoValues}
              />
            </div>
          </main>
          <ProfileActions
            community={community}
            profile={{ id: profile.id, username: profile.username, own: false }}
            isAdmin={false}
            here={self}
            barBelow
            like={
              social ? (
                <LikeButton
                  key={profile.id}
                  community={community}
                  userId={profile.id}
                  iLike={social.iLike}
                  likesMe={social.likesMe}
                  texts={likeTexts}
                  save={(like) => saveLike(profile.id, like)}
                />
              ) : social === undefined ? (
                // The same height while it loads, so the bar does not jump.
                <div className="h-9" />
              ) : null
            }
          />
          <nav aria-label={t.browse.title} className="flex shrink-0 items-center justify-between gap-1 border-t border-line bg-canvas px-2 pb-[max(0rem,env(safe-area-inset-bottom))]">
            <button type="button" aria-label={t.browse.previous} title={t.browse.previous} disabled={position === 0} onClick={() => go(-1)} className="grid size-11 place-items-center rounded-full hover:bg-hover disabled:opacity-30">
              <Icon name="chevronLeft" className="size-7" />
            </button>
            <span className="flex">
              {Array.from({ length: MAX_STARS }, (_, i) => (
                <button key={i} type="button" aria-label={t.browse.rate(i + 1)} title={t.browse.rate(i + 1)} aria-pressed={i < current} onClick={() => rate(i + 1)} className="grid size-11 place-items-center rounded-full hover:bg-hover">
                  <Icon name="starSolid" className={`size-7 ${i < current ? 'text-amber-500' : 'text-line-strong'}`} />
                </button>
              ))}
            </span>
            <button type="button" aria-label={t.browse.next} title={t.browse.next} disabled={position >= last} onClick={() => go(1)} className="grid size-11 place-items-center rounded-full hover:bg-hover disabled:opacity-30">
              <Icon name="chevronRight" className="size-7" />
            </button>
          </nav>
        </>
      ) : (
        <p className="px-6 py-10 text-center text-muted">{t.profiles.empty}</p>
      )}
    </div>
  )
}
