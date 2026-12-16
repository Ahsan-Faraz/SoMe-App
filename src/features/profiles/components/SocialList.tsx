import Link from 'next/link'
import { Avatar } from '@/components/ui/Avatar'
import { Icon } from '@/components/ui/Icon'
import type { LikeTexts } from '@/features/fields/types'
import type { SocialRow } from '../queries'

// Your likes list or your visitors list (client feedback 261214), newest first: icon, username, date
// and time, how you two like each other, and ">" to their profile (Back returns here).
// Likes list: "Match!" where you liked them back. Visitors: "Match!", "Liked me", "I liked" or nothing.
export function SocialList({ community, rows, self, texts, empty, matchOnly = false }: { community: string; rows: SocialRow[]; self: string; texts: LikeTexts; empty: string; matchOnly?: boolean }) {
  if (rows.length === 0) return <p className="px-6 py-10 text-center text-muted">{empty}</p>
  return (
    <ul className="grid">
      {rows.map((row) => {
        const match = row.iLike && row.likesMe
        const status = match ? texts.matchList : matchOnly ? '' : row.likesMe ? texts.likedMe : row.iLike ? texts.iLiked : ''
        return (
          <li key={row.id}>
            <Link
              href={`/${community}/profiles/${row.id}?back=${encodeURIComponent(self)}`}
              className="flex min-h-16 min-w-0 items-center gap-3 border-b border-line px-4 py-2 hover:bg-hover"
            >
              <Avatar name={row.username} seed={row.id} src={row.icon} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold">{row.username}</span>
                <span className="block truncate text-[13px] text-muted">{row.at}</span>
              </span>
              {status ? <span className={`shrink-0 text-[14px] font-semibold ${row.iLike && row.likesMe ? 'text-green-600 dark:text-green-400' : 'text-accent'}`}>{status}</span> : null}
              <Icon name="chevronRight" className="size-5 shrink-0 text-muted" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
