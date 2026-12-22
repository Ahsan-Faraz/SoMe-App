'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { Icon } from '@/components/ui/Icon'
import type { LikeTexts } from '@/features/fields/types'
import { t } from '@/lib/i18n'
import type { Social } from '../social'
import { forgetNewRows } from '../new-rows'
import { useSocialCounts } from '../useSocialCounts'

const row = 'flex min-h-8 min-w-0 items-center gap-3 rounded-lg pr-2 text-[15px] hover:bg-hover'
// The same width for both labels, so the two totals start a few spaces out and line up.
const label = 'min-w-16 shrink-0 font-semibold whitespace-nowrap text-ink'
const total = 'min-w-0 flex-1 truncate text-ink-soft tabular-nums'

// The Likes and Views lines on your own profile (client feedback 261214, 261218):
//   Likes:   1234        + 2  >   (a fat green plus and the new likes)
//   Views:   1234        👁 2  >   (a blue eye and the new visitors; the total is all views ever)
// The plus or eye shows only when there is something new. Each line opens its list, which clears
// it. Read again whenever the profile shows, so coming back from a list shows nothing new.
export function OwnSocialRows({ community, communityId, userId, initial, texts }: { community: string; communityId: string; userId: string; initial: Social; texts: LikeTexts }) {
  const counts = useSocialCounts(communityId, userId, initial) ?? initial
  // Back on your profile, by any way: the lists' grey rows are not new any more (261219).
  useEffect(() => forgetNewRows(community), [community])
  return (
    <>
      <Link href={`/${community}/profiles/likes`} aria-label={`${texts.likes} ${counts.likes}. ${t.likes.openLikes}`} className={row}>
        <span className={label}>{texts.likes}</span>
        <span className={total}>{counts.likes}</span>
        <span className="flex shrink-0 items-center gap-2">
          {counts.newLikes > 0 ? (
            <span className="flex items-center gap-1 font-bold text-green-600 tabular-nums dark:text-green-400">
              <Icon name="plusFat" className="size-4" />
              {counts.newLikes}
              <span className="sr-only">{t.likes.newLikes(counts.newLikes)}</span>
            </span>
          ) : null}
          <Icon name="chevronRight" className="size-5 text-muted" />
        </span>
      </Link>
      <Link href={`/${community}/profiles/visitors`} aria-label={`${t.likes.views} ${counts.views}. ${t.likes.openViews}`} className={row}>
        <span className={label}>{t.likes.views}</span>
        <span className={total}>{counts.views}</span>
        <span className="flex shrink-0 items-center gap-2">
          {counts.newViews > 0 ? (
            <span className="flex items-center gap-1 font-bold text-accent tabular-nums">
              <Icon name="eye" className="size-5" />
              {counts.newViews}
              <span className="sr-only">{t.likes.newViews(counts.newViews)}</span>
            </span>
          ) : null}
          <Icon name="chevronRight" className="size-5 text-muted" />
        </span>
      </Link>
    </>
  )
}
