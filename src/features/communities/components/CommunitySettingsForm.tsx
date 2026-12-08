'use client'

import Link from 'next/link'
import { useState, useTransition, type FormEvent } from 'react'
import { useSaveGroup } from '@/components/ui/SaveGroup'
import { buttonClass } from '@/components/ui/Button'
import { GrowingTextarea } from '@/components/ui/GrowingTextarea'
import { t } from '@/lib/i18n'
import { saveCommunitySettingsAction, type CommunitySettings } from '../actions'
import { COLOR_SCHEMES, type ColorScheme } from '../types'

const field = 'w-full min-w-0 rounded-xl border border-line-strong bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent'

// The community admin's settings (client feedback 261102, 261115): what an application asks for, its
// instructions, direct join, whether approved applications keep their images, 18+ at sign-up and the
// default colour scheme (261205). Which profile fields are required is set in the profile builder.
export function CommunitySettingsForm({ community, initial }: { community: string; initial: CommunitySettings }) {
  const [settings, setSettings] = useState(initial)
  const [saved, setSaved] = useState(initial) // what the server has, to tell unsaved changes
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const set = (change: Partial<CommunitySettings>) => {
    setMessage(null)
    setSettings((current) => ({ ...current, ...change }))
  }

  // Saves these settings; true when it worked. Also run by the start page's Save (SaveGroup).
  async function persist(): Promise<boolean> {
    const sent = settings
    const result = await saveCommunitySettingsAction(community, sent)
    setMessage(result ? { error: true, text: result.error } : { error: false, text: t.settings.saved })
    if (!result) setSaved(sent)
    return !result
  }
  const saveOthers = useSaveGroup(() => JSON.stringify(settings) !== JSON.stringify(saved), persist)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      // The start page above has its own Save: unsaved changes there are saved too (client feedback 261208).
      const othersSaved = await saveOthers()
      const ok = await persist()
      if (ok && !othersSaved) setMessage({ error: true, text: t.settings.startNotSaved })
    })
  }

  const toggles: { key: 'age18' | 'directJoin' | 'image' | 'keepImages' | 'text' | 'names'; label: string; hint?: string; off?: boolean }[] = [
    { key: 'age18', label: t.settings.age18, hint: t.settings.age18Hint },
    { key: 'directJoin', label: t.settings.directJoin, hint: t.settings.directJoinHint },
    { key: 'image', label: t.settings.image, hint: settings.directJoin ? t.settings.noImages : undefined, off: settings.directJoin },
    { key: 'keepImages', label: t.settings.keepImages, hint: settings.directJoin ? t.settings.noImages : t.settings.keepImagesHint, off: settings.directJoin },
    { key: 'text', label: t.settings.text },
    { key: 'names', label: t.settings.names },
  ]

  return (
    <form onSubmit={save} className="mx-auto grid max-w-xl grid-cols-1 gap-6 px-4 py-6 sm:px-8">
      <fieldset className="grid gap-4">
        {/* A legend sits outside the fieldset's grid, so the hint keeps its own space below it. */}
        <legend className="mb-1.5 text-[14px] font-semibold">{t.settings.instructions}</legend>
        <p className="text-[14px] text-ink-soft">{t.settings.instructionsHint}</p>
        {settings.applicationTexts.map((text, index) => (
          <label key={index} className="grid gap-1.5 text-[14px] font-semibold">
            {t.settings.applicationTextLabel(index + 1)}
            <span className="font-normal text-ink-soft">{t.settings.applicationTextWhere[index]}</span>
            <GrowingTextarea
              value={text}
              maxLength={4000}
              rows={2}
              onChange={(event) =>
                set({ applicationTexts: settings.applicationTexts.map((item, i) => (i === index ? event.target.value : item)) as CommunitySettings['applicationTexts'] })
              }
              className={`${field} min-h-16 py-2.5 leading-normal`}
            />
          </label>
        ))}
      </fieldset>

      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.settings.welcome}
        <span className="font-normal text-ink-soft">{t.settings.welcomeHint}</span>
        <GrowingTextarea
          value={settings.welcomeMessage}
          maxLength={4000}
          rows={3}
          onChange={(event) => set({ welcomeMessage: event.target.value })}
          className={`${field} min-h-20 py-2.5 leading-normal`}
        />
      </label>

      <fieldset className="grid gap-3 rounded-2xl bg-sunken p-4">
        <legend className="mb-1 text-[13px] font-bold tracking-wide text-muted uppercase">{t.settings.application}</legend>
        {toggles.map((toggle) => (
          <label key={toggle.key} className={`flex items-start gap-3 text-[16px] ${toggle.off ? 'opacity-50' : ''}`}>
            <input
              type="checkbox"
              checked={settings[toggle.key]}
              disabled={toggle.off}
              onChange={(event) => set({ [toggle.key]: event.target.checked })}
              className="mt-1"
            />
            <span>
              {toggle.label}
              {toggle.hint ? <span className="block text-[14px] text-ink-soft">{toggle.hint}</span> : null}
            </span>
          </label>
        ))}
      </fieldset>

      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.settings.colorScheme}
        <span className="font-normal text-ink-soft">{t.settings.colorSchemeHint}</span>
        <select
          value={settings.colorScheme}
          onChange={(event) => set({ colorScheme: event.target.value as ColorScheme })}
          className={`${field} h-12`}
        >
          {COLOR_SCHEMES.map((scheme) => (
            <option key={scheme} value={scheme}>
              {t.settings.colorSchemes[scheme]}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="grid gap-3">
        <legend className="text-[14px] font-semibold">{t.settings.stateLabels}</legend>
        <p className="text-[14px] text-ink-soft">{t.settings.stateLabelsHint}</p>
        {settings.stateLabels.map((label, index) => (
          <input
            key={index}
            value={label}
            maxLength={40}
            aria-label={t.settings.stateLabel(index + 1)}
            onChange={(event) => set({ stateLabels: settings.stateLabels.map((item, i) => (i === index ? event.target.value : item)) as CommunitySettings['stateLabels'] })}
            className={`${field} h-12`}
          />
        ))}
      </fieldset>

      <Link href={`/${community}/admin/fields`} className={buttonClass('secondary')}>
        {t.settings.requiredFields}
      </Link>

      {message ? (
        <p role={message.error ? 'alert' : 'status'} className={`text-[15px] font-semibold ${message.error ? 'text-danger' : 'text-ink-soft'}`}>
          {message.text}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={`${buttonClass('primary')} disabled:opacity-50`}>
        {pending ? t.settings.saving : t.settings.save}
      </button>
    </form>
  )
}
