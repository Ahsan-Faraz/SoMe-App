'use client'

import Link from 'next/link'
import { useState, useTransition, type FormEvent } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { t } from '@/lib/i18n'
import { USERNAME_MAX, USERNAME_MIN } from '@/lib/limits'
import { addCommunityAdminAction, createCommunityAction, setCommunityAdminAction, type PlatformResult } from '../actions'
import { HEADLINE_MAX, NAME_MAX, type PlatformCommunity } from '../types'

const field = 'h-11 w-full min-w-0 rounded-xl border border-line-strong bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent'

// The platform admin's screen (client feedback 261102): create a community, and appoint or remove
// each community's admins. Only the platform admin does either (D9 note, §3).
export function PlatformCommunities({ communities }: { communities: PlatformCommunity[] }) {
  return (
    <main className="mx-auto grid w-full max-w-xl grid-cols-1 gap-8 px-4 py-6 sm:px-8">
      <CreateCommunity />
      <section className="grid gap-3">
        <h2 className="text-[13px] font-bold tracking-wide text-muted uppercase">{t.platform.communities}</h2>
        {communities.length ? (
          <ul className="grid gap-3">
            {communities.map((community) => (
              <CommunityRow key={community.id} community={community} />
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-muted">{t.platform.none}</p>
        )}
      </section>
    </main>
  )
}

// A new community with its first admin: a login of this domain (by email) and their username there.
function CreateCommunity() {
  const [slug, setSlug] = useState('')
  const [name, setName] = useState('')
  const [headline, setHeadline] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminUsername, setAdminUsername] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    startTransition(async () => {
      const result = await createCommunityAction(slug, name, headline, adminEmail, adminUsername)
      if (result) {
        setError(result.error)
        return
      }
      setSlug('')
      setName('')
      setHeadline('')
      setAdminEmail('')
      setAdminUsername('')
    })
  }

  return (
    <form onSubmit={create} className="grid gap-3 rounded-2xl bg-sunken p-4">
      <h2 className="text-[17px] font-bold">{t.platform.create}</h2>
      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.platform.address}
        <span className="font-normal text-ink-soft">{t.platform.addressHint}</span>
        <input value={slug} required onChange={(event) => setSlug(event.target.value)} autoCapitalize="none" spellCheck={false} className={field} />
      </label>
      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.platform.name}
        <input value={name} required maxLength={NAME_MAX} onChange={(event) => setName(event.target.value)} className={field} />
      </label>
      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.platform.headline}
        <input value={headline} maxLength={HEADLINE_MAX} onChange={(event) => setHeadline(event.target.value)} className={field} />
      </label>
      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.platform.adminEmail}
        <span className="font-normal text-ink-soft">{t.platform.adminEmailHint}</span>
        <input
          type="email"
          value={adminEmail}
          required
          maxLength={320}
          onChange={(event) => setAdminEmail(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className={field}
        />
      </label>
      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.platform.adminUsername}
        <input
          value={adminUsername}
          required
          minLength={USERNAME_MIN}
          maxLength={USERNAME_MAX}
          onChange={(event) => setAdminUsername(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className={field}
        />
      </label>
      {error ? (
        <p role="alert" className="text-[15px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={`${buttonClass('primary')} disabled:opacity-50`}>
        {pending ? t.platform.creating : t.platform.createButton}
      </button>
    </form>
  )
}

// One community: its address, members, admins (each removable), and "Make admin" by a member's
// username or by a login's email (usernames have no "@"). An email shows a second field for the
// username the person gets if they have no account in the community yet.
function CommunityRow({ community }: { community: PlatformCommunity }) {
  const [who, setWho] = useState('')
  const [newUsername, setNewUsername] = useState('')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const byEmail = who.includes('@')

  const run = (action: () => Promise<PlatformResult>, done?: () => void) => {
    setError('')
    startTransition(async () => {
      const result = await action()
      if (result) setError(result.error)
      else done?.()
    })
  }
  const clear = () => {
    setWho('')
    setNewUsername('')
  }
  const removeAdmin = (name: string) => run(() => setCommunityAdminAction(community.id, name, false))
  const makeAdmin = () =>
    run(() => (byEmail ? addCommunityAdminAction(community.id, who, newUsername) : setCommunityAdminAction(community.id, who, true)), clear)

  return (
    <li className="grid gap-3 rounded-2xl border border-line p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={`/${community.slug}`} className="min-w-0 truncate text-[17px] font-bold hover:underline">
          {community.name}
        </Link>
        <span className="shrink-0 text-[14px] text-muted">{t.platform.members(community.members)}</span>
      </div>
      <p className="-mt-2 text-[14px] text-ink-soft">/{community.slug}</p>
      <div className="grid gap-1.5">
        <h3 className="text-[14px] font-semibold">{t.platform.admins}</h3>
        {community.admins.length ? (
          <ul className="flex flex-wrap gap-2">
            {community.admins.map((admin) => (
              <li key={admin} className="flex items-center gap-1 rounded-full bg-rail py-1 pr-1 pl-3 text-[15px]">
                {admin}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => removeAdmin(admin)}
                  aria-label={t.platform.removeAdmin(admin)}
                  className="grid size-7 place-items-center rounded-full text-muted hover:bg-soft-hover hover:text-danger disabled:opacity-50"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[14px] text-muted">{t.platform.noAdmin}</p>
        )}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          makeAdmin()
        }}
        className="grid gap-2"
      >
        <div className="flex gap-2">
          <input
            value={who}
            required
            maxLength={320}
            onChange={(event) => setWho(event.target.value)}
            placeholder={t.platform.usernameOrEmail}
            aria-label={t.platform.usernameOrEmail}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className={field}
          />
          <button type="submit" disabled={pending} className="h-11 shrink-0 rounded-xl bg-rail px-4 text-[15px] font-semibold text-ink hover:bg-soft-hover disabled:opacity-50">
            {t.platform.makeAdmin}
          </button>
        </div>
        {byEmail ? (
          <label className="grid gap-1.5 text-[14px] font-semibold">
            {t.platform.newUsername}
            <span className="font-normal text-ink-soft">{t.platform.newUsernameHint}</span>
            <input
              value={newUsername}
              maxLength={USERNAME_MAX}
              onChange={(event) => setNewUsername(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className={field}
            />
          </label>
        ) : null}
      </form>
      {error ? (
        <p role="alert" className="text-[15px] font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </li>
  )
}
