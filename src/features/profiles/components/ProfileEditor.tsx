'use client'

import { Fragment, useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { MultiSelect } from '@/components/ui/MultiSelect'
import { profileLayout, type Person, type Slot } from '@/features/fields/schema'
import type { ProfileSchema, RequirableBuiltin } from '@/features/fields/types'
import { todayKey } from '@/lib/format'
import { useGoBack } from '@/lib/history'
import { useDraft, writeDraft } from '@/lib/drafts'
import { t } from '@/lib/i18n'
import { PLACE_MAX } from '@/lib/limits'
import { saveApplyingProfileAction, saveProfileAction, setStatusAction, setVisibleAction, type ProfileInput } from '../actions'
import { valueKey, type FieldValue } from '../fields'
import type { Owner } from '../photo'
import { missingRequired } from '../required'
import { sectionHeadline } from '../styles'
import type { Profile } from '../types'
import { control, FieldInput, fieldLabel, RequiredTag } from './FieldInput'
import { PhotoField } from './PhotoField'
import type { BuiltinNodes } from './ProfileAnswers'

const hint = 'text-[13px] font-normal text-muted'

type Editable = Pick<Profile, 'state' | 'statusId' | 'status' | 'lookingForIds' | 'countryId' | 'districtId' | 'place' | 'people' | 'visibleInSearch' | 'values' | 'photoValues' | 'photo'>
type Lists = Pick<ProfileSchema, 'statuses' | 'substatuses' | 'countries' | 'districts' | 'builtins' | 'requiredBuiltins' | 'layout' | 'fields'>

// B1, your own profile. Status sits at the top because it decides which fields the profile has (D4);
// it is picked once. Then the profile in the community's order, as one form saved in one call: the
// main section, then a section per person of the Status with their birth date and the fields set for
// their substatus. `nodes` are the basic fields that are not form inputs (the image, the score, linked
// profiles), server-rendered and placed in order. The score is recomputed by the database.
// Before applying, required fields are marked and the ones still empty (as saved) are listed.
// statusAside: shown at the end of the Status line (the Score, client feedback 261214).
export function ProfileEditor({
  owner,
  profile,
  lists,
  facts,
  statusAside,
  nodes,
}: {
  owner: Owner
  profile: Editable
  lists: Lists
  facts: ReactNode
  statusAside?: ReactNode
  nodes: BuiltinNodes
}) {
  const [message, setMessage] = useState('')
  // The form is a draft of the saved profile: a newer save (fresh props) opens it fresh.
  const version = JSON.stringify([profile.statusId, profile.lookingForIds, profile.countryId, profile.districtId, profile.place, profile.people, profile.values])
  const missing = profile.state === 'profile' ? missingRequired(lists, profile) : []

  return (
    <>
      <div className="mb-5 grid gap-0.5 rounded-2xl bg-sunken px-4 py-3">
        <StatusField slug={owner.slug} statusId={profile.statusId} status={profile.status} statuses={lists.statuses} aside={statusAside} />
        {facts}
        {lists.builtins.visibility ? <VisibleToggle slug={owner.slug} visible={profile.visibleInSearch} /> : null}
        {missing.length > 0 ? <div className="mt-2"><MissingFields missing={missing} /></div> : null}
      </div>
      {profile.statusId ? (
        <EditForm key={version} owner={owner} profile={profile} lists={lists} nodes={nodes} message={message} setMessage={setMessage} />
      ) : (
        // Before the Status is set only the parts that need no Status are shown (e.g. the image).
        <div className="grid gap-5">
          {profileLayout(lists, undefined).main.map((slot) => (slot.type === 'builtin' ? <Fragment key={slot.key}>{nodes[slot.key]}</Fragment> : null))}
          <p className="rounded-2xl border-2 border-dashed border-line-strong p-4 text-[15px] text-muted">{t.profiles.statusFirst}</p>
        </div>
      )}
    </>
  )
}

// Before applying: what still has to be filled in (Status first, then each required field).
function MissingFields({ missing }: { missing: string[] }) {
  return (
    <div role="status" className="rounded-xl border border-accent/40 bg-canvas p-3 text-[14px]">
      <p className="font-semibold">{t.apply.missingFields}</p>
      <ul className="mt-1 list-disc pl-5 text-ink-soft">
        {missing.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </div>
  )
}

// Picked once ("Set status"); after that it is shown locked: only the community admin changes it (A21).
function StatusField({ slug, statusId, status, statuses, aside }: { slug: string; statusId: string | null; status: string; statuses: Lists['statuses']; aside?: ReactNode }) {
  const [choice, setChoice] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const select = useRef<HTMLSelectElement>(null)

  // A status picked while the page was still loading its scripts shows in the list, but React never
  // heard of it: "Set status" stayed grey, and picking the same one again changes nothing (client
  // feedback 261208, Android). Take what the list really shows once the page is live.
  useEffect(() => {
    const shown = select.current?.value
    if (shown) setChoice(shown)
  }, [])

  if (statusId) {
    return (
      <div className="flex min-h-7 min-w-0 items-center justify-between gap-3 text-[15px]">
        <p className="flex min-w-0 items-center gap-1.5">
          <span className="font-semibold text-ink">{t.profiles.status}:</span>
          <Icon name="lock" className="size-4 shrink-0 text-muted" />
          <span className="truncate text-ink-soft">{status}</span>
        </p>
        {aside}
      </div>
    )
  }

  return (
    <div className="grid gap-1.5">
      <label className={fieldLabel}>
        <span>
          {t.profiles.statusChoose}
          <RequiredTag />
        </span>
        <select
          ref={select}
          value={choice}
          onChange={(event) => setChoice(event.target.value)}
          onInput={(event) => setChoice(event.currentTarget.value)}
          // Opening and closing the phone's list focuses and leaves it: catch a pick no event reported.
          onFocus={(event) => setChoice(event.currentTarget.value)}
          onBlur={(event) => setChoice(event.currentTarget.value)}
          className={`${control} h-11`}
        >
          <option value="" disabled>
            {t.profiles.choose}
          </option>
          {statuses
            .filter((item) => item.active)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
        </select>
      </label>
      <span className={hint}>
        {t.profiles.statusHint} {t.profiles.statusOnce}
      </span>
      <button
        type="button"
        disabled={!choice || pending}
        onClick={() =>
          startTransition(async () => {
            const result = await setStatusAction(slug, choice)
            setError(result?.error ?? '')
          })
        }
        className={`${buttonClass('primary')} mt-1 disabled:opacity-40`}
      >
        {pending ? t.profiles.saving : t.profiles.statusConfirm}
      </button>
      {error ? <p className="text-[14px] text-danger">{error}</p> : null}
    </div>
  )
}

// D22: saved as soon as it is toggled; shown at once, back to the saved value if the save fails.
// Shown as "Hidden profile" (client feedback 261208): ticked = not visible in search.
function VisibleToggle({ slug, visible }: { slug: string; visible: boolean }) {
  const [shown, setShown] = useOptimistic(visible)
  const [, startTransition] = useTransition()
  return (
    <label className="grid gap-0.5">
      <span className="flex min-h-11 items-center gap-2.5 text-[15px] font-semibold">
        <input
          type="checkbox"
          checked={!shown}
          onChange={(event) => {
            const next = !event.target.checked
            startTransition(async () => {
              setShown(next)
              await setVisibleAction(slug, next)
            })
          }}
        />
        {t.profiles.hiddenProfile}
      </span>
      <span className={hint}>{t.profiles.hiddenProfileHint}</span>
    </label>
  )
}

type Draft = { lookingFor: string[]; countryId: string; districtId: string; place: string; birthDates: Record<string, string>; values: Record<string, FieldValue> }

function EditForm({
  owner,
  profile,
  lists,
  nodes,
  message,
  setMessage,
}: {
  owner: Owner
  profile: Editable
  lists: Lists
  nodes: BuiltinNodes
  message: string
  setMessage: (message: string) => void
}) {
  const { builtins } = lists
  const goBack = useGoBack()
  // An applicant fills in the profile for their application: a save takes them back to it (261115).
  const applying = profile.state === 'profile' || profile.state === 'applied'
  const layout = profileLayout(lists, lists.statuses.find((item) => item.id === profile.statusId))
  const people = [...(layout.mainPerson ? [layout.mainPerson] : []), ...layout.sections.map((section) => section.person)]
  const activeCountries = lists.countries.filter((country) => country.active || country.id === profile.countryId)
  const savedBirth = (person: Person) => profile.people.find((item) => item.substatusId === person.substatusId && item.n === person.n)?.birthDate ?? ''

  const [start] = useState<Draft>(() => ({
    lookingFor: profile.lookingForIds,
    // One country to choose from: it is picked already.
    countryId: profile.countryId ?? (activeCountries.length === 1 ? (activeCountries[0]?.id ?? '') : ''),
    districtId: profile.districtId ?? '',
    place: profile.place,
    birthDates: Object.fromEntries(people.map((person) => [person.key, savedBirth(person)])),
    values: profile.values,
  }))
  const [draft, setDraft] = useState<Draft>(start)
  const [saved, setSaved] = useState<Draft>(start) // what the server has: tells unsaved changes
  // Unsaved changes survive leaving the app (client feedback 261212). Kept with the profile they were
  // made on: after a newer save (another device, an admin) they no longer apply and are dropped.
  const draftKey = `${owner.userId}:profile:${owner.slug}`
  const base = JSON.stringify(start)
  useDraft(draftKey, { base, draft }, {
    empty: JSON.stringify(draft) === JSON.stringify(saved),
    restore: (kept) => {
      if (kept.base === base) setDraft(kept.draft)
      else writeDraft(draftKey, null)
    },
  })
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  const statusIds = lists.statuses.filter((item) => item.active || draft.lookingFor.includes(item.id)).map((item) => item.id)
  const districts = lists.districts.filter(
    (district) => (district.active || district.id === profile.districtId) && (!builtins.country || district.countryId === draft.countryId),
  )

  const edit = (change: Partial<Draft>) => {
    setMessage('')
    setDraft((current) => ({ ...current, ...change }))
  }

  // What Save sends. Only answers that changed are sent: an untouched field keeps its answer (or stays unanswered).
  function profileInput(): ProfileInput {
    const sections: { person: Person | null; slots: Slot[] }[] = [{ person: null, slots: layout.main }, ...layout.sections]
    const values: ProfileInput['values'] = sections.flatMap(({ person, slots }) =>
      slots.flatMap((slot) => {
        if (slot.type !== 'field' || slot.field.kind === 'photo') return []
        const key = valueKey(slot.field.id, person?.key ?? '')
        const value = draft.values[key]
        if (value === undefined || JSON.stringify(value) === JSON.stringify(profile.values[key])) return []
        return [{ fieldId: slot.field.id, substatusId: person?.substatusId ?? null, n: person?.n ?? 0, value }]
      }),
    )
    return {
      lookingFor: draft.lookingFor,
      countryId: draft.countryId || null,
      districtId: draft.districtId || null,
      place: draft.place,
      birthDates: builtins.age ? people.map((person) => ({ substatusId: person.substatusId, n: person.n, date: draft.birthDates[person.key] ?? '' })) : [],
      values,
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const input = profileInput()
    const sent = draft
    startTransition(async () => {
      if (!applying) {
        const result = await saveProfileAction(owner.slug, input)
        setMessage(result?.error ?? t.profiles.saved)
        if (!result) {
          setSaved(sent)
          writeDraft(draftKey, null)
        }
        return
      }
      // While applying, saving also sends the application once everything is there, and goes back to
      // the application screen when the profile is complete (client feedback 261204).
      const result = await saveApplyingProfileAction(owner.slug, input)
      if ('error' in result) {
        setMessage(result.error)
        return
      }
      setSaved(sent)
      writeDraft(draftKey, null)
      if (result.profileComplete) goBack(`/${owner.slug}/pending`)
      else setMessage(t.profiles.savedFillRequired)
    })
  }

  // "Add / remove linked profiles" leaves the page: unsaved changes (the About text) are saved first,
  // then it opens (client feedback 261208). Linking is for members, never while applying.
  function saveBeforeLinking(event: MouseEvent<HTMLFormElement>) {
    const href = (event.target as HTMLElement).closest('a')?.getAttribute('href')
    if (!href?.endsWith('/linked') || applying || JSON.stringify(draft) === JSON.stringify(saved)) return
    event.preventDefault()
    const input = profileInput()
    startTransition(async () => {
      const result = await saveProfileAction(owner.slug, input)
      if (result) setMessage(result.error)
      else router.push(href)
    })
  }

  // One place in the profile, as an input (or the server-rendered node for the image, score, links).
  const render = (slot: Slot, person: Person | null) => {
    if (slot.type === 'field') {
      const key = valueKey(slot.field.id, person?.key ?? '')
      return slot.field.kind === 'photo' ? (
        <PhotoField
          key={key}
          owner={owner}
          field={slot.field}
          person={{ substatusId: person?.substatusId ?? null, n: person?.n ?? 0 }}
          label={slot.field.label}
          photo={profile.photoValues[key] ?? null}
        />
      ) : (
        <FieldInput key={key} field={slot.field} label={slot.field.label} value={draft.values[key]} onChange={(value) => edit({ values: { ...draft.values, [key]: value } })} />
      )
    }
    // Basic fields the admin made required (client feedback 261208).
    const mustFill = (key: RequirableBuiltin) => lists.requiredBuiltins.includes(key)
    switch (slot.key) {
      case 'age': {
        const who = person ?? layout.mainPerson
        if (!who) return null
        return (
          <label key="age" className={fieldLabel}>
            <span>
              {t.profiles.birthDate}
              {mustFill('age') ? <RequiredTag /> : null}
            </span>
            <input
              type="date"
              value={draft.birthDates[who.key] ?? ''}
              max={todayKey()}
              onChange={(event) => edit({ birthDates: { ...draft.birthDates, [who.key]: event.target.value } })}
              className={`${control} h-11`}
            />
          </label>
        )
      }
      case 'lookingFor':
        return (
          <MultiSelect
            key="lookingFor"
            label={t.profiles.lookingFor}
            options={statusIds}
            format={(id) => lists.statuses.find((item) => item.id === id)?.label ?? ''}
            value={draft.lookingFor}
            onChange={(lookingFor) => edit({ lookingFor })}
            placeholder={t.profiles.choose}
            tag={mustFill('lookingFor') ? <RequiredTag /> : null}
          />
        )
      case 'country':
        return (
          <label key="country" className={fieldLabel}>
            <span>
              {t.profiles.country}
              {mustFill('country') ? <RequiredTag /> : null}
            </span>
            <select
              value={draft.countryId}
              onChange={(event) => {
                const countryId = event.target.value
                // A district belongs to one country: picking another country clears it.
                const keep = lists.districts.some((district) => district.id === draft.districtId && district.countryId === countryId)
                edit({ countryId, districtId: keep ? draft.districtId : '' })
              }}
              className={`${control} h-11`}
            >
              <option value="">{t.profiles.choose}</option>
              {activeCountries.map((country) => (
                <option key={country.id} value={country.id}>
                  {country.label}
                </option>
              ))}
            </select>
          </label>
        )
      case 'district':
        return (
          <label key="district" className={fieldLabel}>
            <span>
              {t.profiles.district}
              {mustFill('district') ? <RequiredTag /> : null}
            </span>
            <select value={draft.districtId} onChange={(event) => edit({ districtId: event.target.value })} className={`${control} h-11`} disabled={builtins.country && !draft.countryId}>
              <option value="">{t.profiles.choose}</option>
              {districts.map((district) => (
                <option key={district.id} value={district.id}>
                  {district.label}
                </option>
              ))}
            </select>
          </label>
        )
      case 'place':
        return (
          <label key="place" className={fieldLabel}>
            {t.profiles.place}
            <input value={draft.place} maxLength={PLACE_MAX} onChange={(event) => edit({ place: event.target.value })} className={`${control} h-11`} />
          </label>
        )
      default:
        return <Fragment key={slot.key}>{nodes[slot.key]}</Fragment>
    }
  }

  return (
    // grid-cols-1 is minmax(0, 1fr): a wide photo or a long choice never makes the form, and with it the
    // Save button, wider than the screen (client feedback 261205; iPhone Safari sizes it by the photo).
    <form className="grid grid-cols-1 gap-5" onSubmit={submit} onClickCapture={saveBeforeLinking}>
      {layout.main.map((slot) => render(slot, null))}
      {layout.sections.map(({ person, slots }) => (
        <fieldset key={person.key} className="mt-6 grid min-w-0 grid-cols-1 gap-5">
          {layout.sections.length > 1 ? <legend className={`${sectionHeadline} mb-5`}>{person.label}</legend> : null}
          {slots.map((slot) => render(slot, person))}
        </fieldset>
      ))}
      <div className="sticky bottom-0 -mx-1 flex items-center gap-3 bg-canvas px-1 py-3">
        <button type="submit" disabled={pending} className={`${buttonClass('primary')} flex-1 disabled:opacity-40`}>
          {pending ? t.profiles.saving : t.profiles.save}
        </button>
        <p role="status" className={`text-[14px] ${message === t.profiles.saved ? 'text-accent' : 'text-danger'}`}>
          {pending ? '' : message}
        </p>
      </div>
    </form>
  )
}
