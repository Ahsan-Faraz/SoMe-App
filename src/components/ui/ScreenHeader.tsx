import type { ReactNode } from 'react'
import { BackLink } from './BackLink'

// backHref = the screen's parent, used only when there is no previous screen to go back to.
// With `leading` (your icon, a profile's icon) both sides grow with what they hold and share the
// rest equally, so the title sits in the middle and no button is ever cut off.
export function ScreenHeader({ title, backHref, leading, right }: { title: ReactNode; backHref?: string; leading?: ReactNode; right?: ReactNode }) {
  return (
    <header
      className={`sticky top-0 z-10 grid h-14 shrink-0 items-center border-b border-line bg-canvas px-2 ${leading ? 'grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)]' : 'grid-cols-[3rem_minmax(0,1fr)_auto]'}`}
    >
      <div className="flex items-center">
        {backHref ? <BackLink fallback={backHref} /> : null}
        {leading}
      </div>
      <h1 className="min-w-0 truncate text-center text-[17px] font-bold">{title}</h1>
      <div className="flex min-w-12 justify-end">{right}</div>
    </header>
  )
}
