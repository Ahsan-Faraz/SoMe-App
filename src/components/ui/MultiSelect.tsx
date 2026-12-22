'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { t } from '@/lib/i18n'
import { Icon } from './Icon'
import { holdChoice, tapChoice } from './not-choice'
import { holdable, useHold } from './useHold'

// Multi-select drop-down: a closed field showing the choices; opens a list of checkboxes in place
// (in the page flow, so it never hides under a sticky bar). Opened low on the screen, the page scrolls
// just enough to show the whole list, above a sticky Save bar (client feedback 261212: you had to scroll
// to see the choices). not: as in ChipSelect, press and hold a choice for NOT (red).
export function MultiSelect({
  label,
  options,
  value,
  not,
  onChange,
  placeholder,
  showLabel = true,
  format = (option) => option,
  tag = null,
}: {
  label: string
  tag?: ReactNode // after the label, e.g. "Required"
  options: readonly string[]
  value: string[]
  not?: string[]
  onChange: (value: string[], not: string[]) => void
  placeholder: string
  // false when a surrounding fieldset already names the field.
  showLabel?: boolean
  // Text shown for an option, when the values are ids.
  format?: (option: string) => string
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const hold = useHold()
  const inOrder = (chosen: string[]) => options.filter((item) => chosen.includes(item))
  const change = ([next, nextNot]: [string[], string[]]) => onChange(inOrder(next), inOrder(nextNot))

  // Close when tapping anywhere else, like a native select.
  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const details = ref.current
      if (details?.open && !details.contains(event.target as Node)) details.open = false
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  return (
    <div className="grid min-w-0 grid-cols-1 gap-1.5">
      {showLabel ? (
        <span className="text-[14px] font-semibold text-ink">
          {label}
          {tag}
        </span>
      ) : null}
      <details
        ref={ref}
        className="group"
        onToggle={(event) => {
          if (event.currentTarget.open) list.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        }}
      >
        <summary className="flex h-11 cursor-pointer list-none items-center gap-2 rounded-xl border border-line-strong bg-canvas px-3 text-[16px] text-ink group-open:border-accent [&::-webkit-details-marker]:hidden">
          <span className={`min-w-0 flex-1 truncate ${value.length || not?.length ? '' : 'text-muted'}`}>
            {value.length || not?.length ? value.map(format).join(', ') : placeholder}
            {not?.length ? (
              <span className="text-danger">
                {value.length ? ', ' : ''}
                {not.map((option) => t.common.not(format(option))).join(', ')}
              </span>
            ) : null}
          </span>
          <Icon name="chevronRight" className="size-5 rotate-90 text-muted transition-transform group-open:-rotate-90" />
        </summary>
        <ul ref={list} role="group" aria-label={label} className="mt-1 max-h-64 scroll-mb-24 overflow-y-auto overscroll-contain rounded-xl border border-line bg-canvas py-1">
          {options.map((option) => {
            const no = not?.includes(option) ?? false
            return (
              <li key={option}>
                <label
                  {...(not ? hold(() => change(holdChoice(option, value, not))) : {})}
                  className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 text-[16px] hover:bg-hover ${not ? holdable : ''} ${no ? 'font-semibold text-danger' : ''}`}
                >
                  <input type="checkbox" checked={value.includes(option) || no} onChange={() => change(tapChoice(option, value, not))} className={no ? 'accent-danger' : undefined} />
                  {no ? t.common.not(format(option)) : format(option)}
                </label>
              </li>
            )
          })}
        </ul>
      </details>
    </div>
  )
}
