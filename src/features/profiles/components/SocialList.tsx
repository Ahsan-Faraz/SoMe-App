'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Icon } from '@/components/ui/Icon'
import type { LikeTexts } from '@/features/fields/types'
import { newRowsKey, openedKey } from '../new-rows'
import type { SocialRow } from '../queries'

// Your likes list or your visitors list (client feedback 261214), newest first: icon, username, date
// and time, how you two like each other, and ">" to their profile (Back returns here).
// Likes list: "Match!" where you liked them back. Visitors: "Match!", "Liked me", "I liked" or nothing.
//
// New rows have a grey background (261218). Opening the list marks them seen (MarkSeen), so the
// server says "not new" from then on: the list notes which rows were new when you open a profile from
// it, shows them grey again when you come back, and forgets them when you leave the list any other way
// or your own profile shows (OwnSocialRows).
export function SocialList({ community, kind, rows, self, texts, empty }: { community: string; kind: 'likes' | 'views'; rows: SocialRow[]; self: string; texts: LikeTexts; empty: string }) {
  const key = newRowsKey(community, kind) // the rows that were new, while you look at their profiles
  const opened = openedKey(community, kind) // when you last tapped a row to open a profile
  const visible = useRef(false)
  const [kept, setKept] = useState<string[]>([])

  // Each time the list shows (pages stay alive, so also on coming back from a profile).
  useEffect(() => {
    visible.current = true
    const shownAt = Date.now()
    const back = sessionStorage.getItem(opened) !== null
    setKept(back ? readIds(sessionStorage.getItem(key)) : [])
    return () => {
      visible.current = false
      // Left without opening a profile from here: forget. Checked just after, because React may
      // hide and show the list again at once (development), which is not leaving.
      setTimeout(() => {
        if (!visible.current && Number(sessionStorage.getItem(opened) ?? 0) < shownAt) {
          sessionStorage.removeItem(key)
          sessionStorage.removeItem(opened)
        }
      }, 0)
    }
  }, [key, opened])

  if (rows.length === 0) return <p className="px-6 py-10 text-center text-muted">{empty}</p>
  return (
    <ul className="grid">
      {rows.map((row) => {
        const match = row.iLike && row.likesMe
        const status = match ? texts.matchList : kind === 'likes' ? '' : row.likesMe ? texts.likedMe : row.iLike ? texts.iLiked : ''
        // New since you last opened the list (the server), or new before you opened a profile from it.
        const isNew = row.isNew || kept.includes(row.id)
        return (
          <li key={row.id}>
            <Link
              href={`/${community}/profiles/${row.id}?back=${encodeURIComponent(self)}`}
              onClick={() => {
                const ids = rows.filter((item) => item.isNew || kept.includes(item.id)).map((item) => item.id)
                sessionStorage.setItem(key, JSON.stringify(ids))
                sessionStorage.setItem(opened, String(Date.now()))
              }}
              className={`flex min-h-16 min-w-0 items-center gap-3 border-b border-line px-4 py-2 hover:bg-hover ${isNew ? 'bg-soft' : ''}`}
            >
              <Avatar name={row.username} seed={row.id} src={row.icon} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold">{row.username}</span>
                <span className="block truncate text-[13px] text-muted">{row.at}</span>
              </span>
              {status ? <span className={`shrink-0 text-[14px] font-semibold ${match ? 'text-green-600 dark:text-green-400' : 'text-accent'}`}>{status}</span> : null}
              <Icon name="chevronRight" className="size-5 shrink-0 text-muted" />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function readIds(json: string | null): string[] {
  try {
    const value: unknown = JSON.parse(json ?? '[]')
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}
