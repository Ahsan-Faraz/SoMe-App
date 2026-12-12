'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { t } from '@/lib/i18n'
import { saveBuiltinsAction, saveRequiredBuiltinsAction } from '../actions'
import { BUILTINS, REQUIRABLE_BUILTINS, type Builtin, type Builtins, type RequirableBuiltin } from '../types'

const requirable = (key: Builtin): key is RequirableBuiltin => (REQUIRABLE_BUILTINS as readonly Builtin[]).includes(key)

// The basic fields this community's profiles show, and (client feedback 261208, 261212) which of
// Profile image, Looking for, Age, Country and District must be filled before applying. Each switch
// saves at once and moves first; it goes back on its own if the save fails.
export function BuiltinsForm({ community, builtins, required }: { community: string; builtins: Builtins; required: RequirableBuiltin[] }) {
  const [shown, setShown] = useOptimistic(builtins)
  const [must, setMust] = useOptimistic(required)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const toggle = (key: Builtin, on: boolean) => {
    const next = { ...shown, [key]: on }
    setError(null)
    startTransition(async () => {
      setShown(next)
      const result = await saveBuiltinsAction(community, next)
      if (result) setError(result.error)
    })
  }
  const toggleRequired = (key: RequirableBuiltin, on: boolean) => {
    const next = on ? [...must, key] : must.filter((item) => item !== key)
    setError(null)
    startTransition(async () => {
      setMust(next)
      const result = await saveRequiredBuiltinsAction(community, next)
      if (result) setError(result.error)
    })
  }

  return (
    <section className="grid grid-cols-1 gap-3">
      <h2 className="text-[13px] font-bold tracking-wide text-muted uppercase">{t.builder.basics}</h2>
      <p className="text-[14px] text-ink-soft">{t.builder.basicsHint}</p>
      <div className="grid grid-cols-1 gap-2 rounded-2xl bg-sunken p-4">
        {BUILTINS.map((key) => (
          <div key={key} className="flex min-h-8 items-start justify-between gap-3">
            <label className="flex items-start gap-3 text-[16px]">
              <input type="checkbox" checked={shown[key]} onChange={(event) => toggle(key, event.target.checked)} className="mt-1" />
              {t.builder.builtins[key]}
            </label>
            {requirable(key) && shown[key] ? (
              <label className="flex shrink-0 items-center gap-2 text-[14px] text-ink-soft">
                <input
                  type="checkbox"
                  checked={must.includes(key)}
                  onChange={(event) => toggleRequired(key, event.target.checked)}
                  aria-label={t.builder.basicRequiredLabel(t.builder.builtins[key])}
                />
                {t.builder.basicRequired}
              </label>
            ) : null}
          </div>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-[15px] text-danger">
          {error}
        </p>
      ) : null}
    </section>
  )
}
