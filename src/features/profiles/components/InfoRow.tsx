import type { ReactNode } from 'react'

// One short line at the top of a profile ("Status: Man", "Likes: 112"), kept low so the main
// picture comes soon (client feedback 261214). `aside` sits at the right end of the line.
export function InfoRow({ label, value, aside }: { label: string; value?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex min-h-7 min-w-0 items-center justify-between gap-3 text-[15px]">
      <p className="min-w-0">
        <span className="font-semibold text-ink">{label}</span> <span className="text-ink-soft">{value}</span>
      </p>
      {aside ? <span className="flex shrink-0 items-center gap-1">{aside}</span> : null}
    </div>
  )
}
