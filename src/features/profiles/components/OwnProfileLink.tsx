import Link from 'next/link'
import { Avatar } from '@/components/ui/Avatar'
import type { Viewer } from '@/features/auth/types'
import { t } from '@/lib/i18n'
import { SocialMarks } from './SocialMarks'

// Your own round icon at the left of the Chats, Profiles and Ads headers (client feedback 261204). It
// opens your profile, and Back returns to the tab. Wide screens show it in the side rail instead.
// It carries the new-likes and new-visitors marks (client feedback 261214).
export function OwnProfileLink({
  community,
  communityId,
  viewer,
  back,
}: {
  community: string
  communityId: string
  viewer: Pick<Viewer, 'userId' | 'username' | 'icon'>
  back: string
}) {
  return (
    <Link
      href={`/${community}/profiles/${viewer.userId}?back=${encodeURIComponent(back)}`}
      aria-label={t.chats.yourProfile}
      title={t.chats.yourProfile}
      className="inline-flex size-11 items-center justify-center rounded-full hover:bg-hover rail:hidden"
    >
      <span className="relative">
        <Avatar name={viewer.username} seed={viewer.userId} size="sm" src={viewer.icon} />
        <SocialMarks communityId={communityId} userId={viewer.userId} />
      </span>
    </Link>
  )
}
