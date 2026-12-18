'use client'

import { Icon } from '@/components/ui/Icon'
import { t } from '@/lib/i18n'
import { useSocialCounts } from '../useSocialCounts'

// The marks on your own round icon in the Chats, Profiles and Ads headers and the side rail (client
// feedback 261214): a small fat green plus for new likes, a blue eye for new visitors (no circle, 261218). Each goes once
// you open that list on your profile. Place it inside a `relative` box around the icon.
export function SocialMarks({ communityId, userId }: { communityId: string; userId: string }) {
  const counts = useSocialCounts(communityId, userId)
  if (!counts || (counts.newLikes === 0 && counts.newViews === 0)) return null
  return (
    <>
      {counts.newLikes > 0 ? (
        <span title={t.likes.newLikes(counts.newLikes)} className="absolute -top-1.5 -right-2 text-green-600 dark:text-green-400">
          <Icon name="plusFat" className="size-3.5" />
          <span className="sr-only">{t.likes.newLikes(counts.newLikes)}</span>
        </span>
      ) : null}
      {counts.newViews > 0 ? (
        <span title={t.likes.newViews(counts.newViews)} className="absolute -right-2 -bottom-1.5 text-accent">
          <Icon name="eye" className="size-4" />
          <span className="sr-only">{t.likes.newViews(counts.newViews)}</span>
        </span>
      ) : null}
    </>
  )
}
