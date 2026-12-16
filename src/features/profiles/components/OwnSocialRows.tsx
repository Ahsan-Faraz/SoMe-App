'use client'

import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import type { LikeTexts } from '@/features/fields/types'
import { t } from '@/lib/i18n'
import type { Social } from '../social'
import { useSocialCounts } from '../useSocialCounts'

const row = 'flex min-h-9 min-w-0 items-center justify-between gap-3 rounded-lg text-[15px] hover:bg-hover'

// The Likes and Views lines on your own profile (client feedback 261214): "Likes: 112 +3 >" with the
// new likes in green, "Views: 👁 +8 >" with the new visitors in blue. Each opens its list, which
// clears its "+". Read again whenever the profile shows, so coming back from a list shows no "+".
export function OwnSocialRows({ community, communityId, userId, initial, texts }: { community: string; communityId: string; userId: string; initial: Social; texts: LikeTexts }) {
  const counts = useSocialCounts(communityId, userId, initial) ?? initial
  return (
    <>
      <Link href={`/${community}/profiles/likes`} aria-label={`${texts.likes} ${counts.likes}. ${t.likes.openLikes}`} className={row}>
        <p className="min-w-0">
          <span className="font-semibold text-ink">{texts.likes}</span> <span className="text-ink-soft">{counts.likes}</span>
        </p>
        <span className="flex shrink-0 items-center gap-1">
          {counts.newLikes > 0 ? <span className="font-bold text-green-600 tabular-nums dark:text-green-400">+{counts.newLikes}</span> : null}
          <Icon name="chevronRight" className="size-5 text-muted" />
        </span>
      </Link>
      <Link href={`/${community}/profiles/visitors`} aria-label={`${t.likes.views} ${t.likes.openViews}`} className={row}>
        <p className="font-semibold text-ink">{t.likes.views}</p>
        <span className="flex shrink-0 items-center gap-1 text-accent">
          <Icon name="eye" className="size-5" />
          {counts.newViews > 0 ? <span className="font-bold tabular-nums">+{counts.newViews}</span> : null}
          <Icon name="chevronRight" className="size-5 text-muted" />
        </span>
      </Link>
    </>
  )
}
