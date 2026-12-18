'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { t } from '@/lib/i18n'
import { saveLikeTextsAction } from '../actions'
import { LIKE_TEXT_KEYS, LIKE_TEXT_MAX, type LikeTexts } from '../types'

const control = 'h-11 min-w-0 rounded-xl border border-line-strong bg-canvas px-3 text-[16px] font-normal text-ink outline-none focus:border-accent'

// Profile builder, "Like system" (client feedback 261214): the texts of the like button, the Likes
// line and the lists. A text left as the default (or emptied) follows the app's default.
export function LikeTextsForm({ community, texts }: { community: string; texts: LikeTexts }) {
  const [message, setMessage] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const next = Object.fromEntries(
      LIKE_TEXT_KEYS.map((key) => {
        const value = String(data.get(key) ?? '').trim()
        return [key, value === t.likes.defaults[key] ? '' : value]
      }),
    ) as LikeTexts
    setMessage('')
    startTransition(async () => {
      const result = await saveLikeTextsAction(community, next)
      setMessage(result ? result.error : t.likes.saved)
    })
  }

  return (
    // Keyed by the saved texts: a newer save opens the form fresh.
    <form key={JSON.stringify(texts)} onSubmit={submit} className="grid grid-cols-1 gap-3">
      <h2 className="text-[13px] font-bold tracking-wide text-muted uppercase">{t.likes.builderTitle}</h2>
      <p className="text-[14px] text-ink-soft">{t.likes.builderHint}</p>
      <div className="grid grid-cols-1 gap-3 rounded-2xl bg-sunken p-4">
        {LIKE_TEXT_KEYS.map((key) => (
          <label key={key} className="grid min-w-0 grid-cols-1 gap-1 text-[14px] font-semibold">
            {t.likes.builderLabels[key]}
            <input name={key} defaultValue={texts[key]} placeholder={t.likes.defaults[key]} maxLength={LIKE_TEXT_MAX} className={control} />
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={`${buttonClass('primary')} disabled:opacity-40`}>
          {pending ? t.likes.saving : t.likes.save}
        </button>
        {message ? (
          <p role="status" className={`text-[14px] ${message === t.likes.saved ? 'text-accent' : 'text-danger'}`}>
            {message}
          </p>
        ) : null}
      </div>
    </form>
  )
}
