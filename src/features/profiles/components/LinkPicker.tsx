'use client'

import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Icon } from '@/components/ui/Icon'
import { t } from '@/lib/i18n'
import { LINK_COMMENT_MAX, LINKED_PROFILES_MAX } from '@/lib/limits'
import { createClient } from '@/lib/supabase/browser'
import { useDraft } from '@/lib/use-draft'
import { setLinkAction, setLinkCommentAction } from '../actions'
import { profilePhotoUrl } from '../photo'
import type { LinkedProfile } from '../types'

const SEARCH_DELAY_MS = 250
const SEARCH_LIMIT = 20

type Change = { on: boolean; item: LinkedProfile }

// A32: your links first (remove, and a short comment on each), then people to link: those who linked to you (so you can link
// back), or the names matching the search. A link is confirmed when the other person links back:
// until then it is dimmed. Changes show at once and go back if the database refuses them.
export function LinkPicker({ slug, communityId, linked, linkedYou }: { slug: string; communityId: string; linked: LinkedProfile[]; linkedYou: LinkedProfile[] }) {
  const [list, change] = useOptimistic(linked, (current, { on, item }: Change) => (on ? [...current, item] : current.filter((row) => row.id !== item.id)))
  const [, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ query: string; items: LinkedProfile[] }>({ query: '', items: [] })
  const text = query.trim()

  // Search as you type, after a short pause; a slower, older answer never replaces a newer one.
  useEffect(() => {
    if (!text) return
    let current = true
    const timer = setTimeout(async () => {
      const { data } = await createClient().rpc('member_names', { p_community: communityId, p_query: text, p_limit: SEARCH_LIMIT })
      if (!current) return
      setFound({
        query: text,
        items: (data ?? []).map((row) => ({ id: row.user_id, username: row.username, icon: row.icon ? profilePhotoUrl(row.icon) : null, confirmed: false, comment: '' })),
      })
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [communityId, text])

  function save(on: boolean, item: LinkedProfile) {
    setError('')
    startTransition(async () => {
      change({ on, item })
      const result = await setLinkAction(slug, item.id, on)
      if (result) setError(result.error)
    })
  }

  const full = list.length >= LINKED_PROFILES_MAX
  const linkedIds = new Set(list.map((item) => item.id))
  const youIds = new Set(linkedYou.map((item) => item.id))
  const others = (text ? (found.query === text ? found.items : []) : linkedYou).filter((item) => !linkedIds.has(item.id))

  return (
    <>
      <div className="border-b border-line px-4 py-3">
        <label className="mx-auto flex h-11 max-w-xl items-center gap-2 rounded-xl bg-rail px-3 text-ink focus-within:ring-2 focus-within:ring-accent">
          <Icon name="search" className="size-5" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.linked.search}
            aria-label={t.linked.search}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink/50"
          />
        </label>
      </div>
      <div className="mx-auto max-w-xl pb-10">
        {list.length > 0 ? (
          <ul className="divide-y divide-line border-b-4 border-line">
            {list.map((item) => (
              <Row key={item.id} item={item} note={item.confirmed ? null : t.linked.waiting} label={t.linked.remove(item.username)} icon="trash" danger onClick={() => save(false, item)}>
                <LinkComment slug={slug} item={item} onError={setError} />
              </Row>
            ))}
          </ul>
        ) : null}
        {error ? <p role="alert" className="px-4 py-3 text-[14px] text-danger">{error}</p> : null}
        {full ? <p className="px-4 py-3 text-[14px] text-muted">{t.linked.full(LINKED_PROFILES_MAX)}</p> : null}
        {!text && others.length === 0 ? <p className="px-4 py-3 text-[14px] text-muted">{t.linked.searchHint}</p> : null}
        {text && found.query === text && others.length === 0 ? <p className="px-4 py-3 text-[14px] text-muted">{t.linked.noResults}</p> : null}
        <ul className="divide-y divide-line">
          {others.map((item) => (
            <Row
              key={item.id}
              item={item}
              note={youIds.has(item.id) ? t.linked.linkedYou : null}
              label={t.linked.add(item.username)}
              icon="plus"
              disabled={full}
              onClick={() => save(true, { ...item, confirmed: youIds.has(item.id) })}
            />
          ))}
        </ul>
      </div>
    </>
  )
}

function Row({
  item,
  note,
  label,
  icon,
  danger = false,
  disabled = false,
  onClick,
  children = null,
}: {
  item: LinkedProfile
  note: string | null
  label: string
  icon: 'plus' | 'trash'
  danger?: boolean
  disabled?: boolean
  onClick: () => void
  children?: ReactNode // under the name: the comment of one of your links
}) {
  // A link of yours that is still waiting for the other person is dimmed.
  const waiting = danger && note !== null
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 [contain-intrinsic-size:auto_60px] [content-visibility:auto]">
      <span className={`flex min-w-0 flex-1 items-center gap-3 ${waiting ? 'opacity-50' : ''}`}>
        <Avatar name={item.username} seed={item.id} src={item.icon} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold">{item.username}</span>
          {note ? <span className={`block truncate text-[13px] ${waiting ? 'text-muted' : 'font-semibold text-accent'}`}>{note}</span> : null}
        </span>
      </span>
      {children}
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={onClick}
        className={`grid size-10 shrink-0 place-items-center rounded-full disabled:opacity-30 ${danger ? 'text-ink hover:bg-danger/10 hover:text-danger' : 'bg-rail text-ink hover:bg-soft-hover'}`}
      >
        <Icon name={icon} className="size-5" />
      </button>
    </li>
  )
}

// Your short comment on a link ("My partner"), shown next to it on your profile. Saved with the Save
// button (or Enter), and also when the field is left, so nothing typed is lost; each text is sent once.
// "Saved" shows only after a save here; the drafts follow the saved comment without remounting.
function LinkComment({ slug, item, onError }: { slug: string; item: LinkedProfile; onError: (error: string) => void }) {
  const [comment, setComment] = useDraft(item.comment)
  const [saved, setSaved] = useDraft(item.comment) // the last text saved (and not refused)
  const [justSaved, setJustSaved] = useState(false)
  const [pending, startTransition] = useTransition()
  const dirty = comment.trim() !== saved
  const field = useRef<HTMLInputElement>(null)

  // After a save the field lets go (client feedback 261208): no blinking cursor, the phone's keyboard
  // closes. After the render, so the blur sees the saved text and doesn't save again.
  useEffect(() => {
    if (justSaved) field.current?.blur()
  }, [justSaved])

  function save() {
    if (!dirty || pending) return
    const text = comment.trim()
    onError('')
    startTransition(async () => {
      const result = await setLinkCommentAction(slug, item.id, text)
      if (result) onError(result.error)
      else {
        setSaved(text)
        setJustSaved(true)
      }
    })
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
      className="order-last flex w-full gap-2"
    >
      <input
        ref={field}
        value={comment}
        maxLength={LINK_COMMENT_MAX}
        aria-label={t.linked.comment(item.username)}
        placeholder={t.linked.commentPlaceholder}
        readOnly={pending} // not disabled: the focus stays in the field while it saves
        onChange={(event) => {
          setComment(event.target.value)
          setJustSaved(false)
        }}
        onBlur={save}
        className="h-10 min-w-0 flex-1 rounded-xl border border-line-strong bg-canvas px-3 text-[15px] text-ink outline-none focus:border-accent"
      />
      <button
        type="submit"
        disabled={!dirty || pending}
        // Keeps the focus in the field, so the click saves once (not blur and then submit).
        onMouseDown={(event) => event.preventDefault()}
        className="h-10 shrink-0 rounded-xl bg-accent px-4 text-[15px] font-semibold text-white hover:bg-accent-hover disabled:bg-soft disabled:text-muted"
      >
        {pending ? t.linked.saving : !dirty && justSaved ? t.linked.saved : t.linked.save}
      </button>
    </form>
  )
}
