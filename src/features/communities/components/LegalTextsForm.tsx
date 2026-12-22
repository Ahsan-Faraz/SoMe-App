'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { GrowingTextarea } from '@/components/ui/GrowingTextarea'
import { Markdown } from '@/components/ui/Markdown'
import { t } from '@/lib/i18n'
import { LEGAL_TEXT_MAX } from '@/lib/limits'
import { saveLegalTextsAction } from '../actions'

// The community's own terms of use and privacy terms (client feedback 261219), in Markdown with a
// preview. Empty = the default page stays. privacyDefault: the built-in privacy terms to start from.
export function LegalTextsForm({ community, initial, privacyDefault }: { community: string; initial: { terms: string; privacy: string }; privacyDefault: string }) {
  const [texts, setTexts] = useState(initial)
  const [saved, setSaved] = useState(initial) // "Open page" shows only without unsaved changes, which it would lose
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const set = (change: Partial<typeof texts>) => {
    setMessage(null)
    setTexts((current) => ({ ...current, ...change }))
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      const sent = texts
      const result = await saveLegalTextsAction(community, sent)
      if (!result) setSaved(sent)
      setMessage(result ? { error: true, text: result.error } : { error: false, text: t.settings.saved })
    })
  }

  const clean = texts.terms === saved.terms && texts.privacy === saved.privacy

  return (
    <form onSubmit={save} className="mx-auto grid max-w-xl grid-cols-1 gap-8 px-4 py-6 pb-16 sm:px-8">
      <div className="rounded-2xl bg-sunken p-4 text-[14px] text-ink-soft">
        <p>{t.legal.help}</p>
        <p className="mt-2 font-mono text-[13px] whitespace-pre-line text-ink">{t.legal.example}</p>
      </div>
      <TextEditor title={t.legal.terms} hint={t.legal.termsHint} href={clean ? `/${community}/terms` : null} value={texts.terms} onChange={(terms) => set({ terms })} />
      <TextEditor title={t.legal.privacy} hint={t.legal.privacyHint} href={clean ? `/${community}/privacy` : null} value={texts.privacy} startFrom={privacyDefault} onChange={(privacy) => set({ privacy })} />
      <div className="grid gap-3">
        {message ? (
          <p role={message.error ? 'alert' : 'status'} className={`text-[15px] font-semibold ${message.error ? 'text-danger' : 'text-ink-soft'}`}>
            {message.text}
          </p>
        ) : null}
        <button type="submit" disabled={pending} className={buttonClass('primary')}>
          {pending ? t.settings.saving : t.settings.save}
        </button>
      </div>
    </form>
  )
}

const small = 'text-[14px] font-semibold text-accent hover:underline'

function TextEditor({ title, hint, href, value, startFrom, onChange }: { title: string; hint: string; href: string | null; value: string; startFrom?: string; onChange: (value: string) => void }) {
  const [preview, setPreview] = useState(false)
  return (
    <section className="grid grid-cols-1 gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-bold">{title}</h2>
        <span className="flex shrink-0 gap-4">
          {value.trim() ? (
            <button type="button" aria-pressed={preview} onClick={() => setPreview(!preview)} className={small}>
              {preview ? t.legal.edit : t.legal.preview}
            </button>
          ) : null}
          {href ? (
            <a href={href} className={small}>
              {t.legal.open}
            </a>
          ) : null}
        </span>
      </div>
      <p className="text-[14px] text-ink-soft">{hint}</p>
      {preview && value.trim() ? (
        <div className="rounded-2xl border border-line p-4">
          <Markdown text={value} />
        </div>
      ) : (
        <GrowingTextarea
          aria-label={title}
          value={value}
          rows={8}
          maxLength={LEGAL_TEXT_MAX}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-48 w-full min-w-0 rounded-xl border border-line-strong bg-canvas px-3 py-2.5 text-[16px] leading-normal text-ink outline-none focus:border-accent"
        />
      )}
      {startFrom && !value.trim() ? (
        <button type="button" onClick={() => onChange(startFrom)} className={`${small} w-fit`}>
          {t.legal.startFrom}
        </button>
      ) : null}
    </section>
  )
}
