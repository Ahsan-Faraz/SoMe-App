import Link from 'next/link'
import { Avatar } from '@/components/ui/Avatar'
import type { Viewer } from '@/features/auth/types'
import { t } from '@/lib/i18n'

// Your own round icon at the left of the Chats, Profiles and Ads headers (client feedback 261204). It
// opens your profile, and Back returns to the tab. Wide screens show it in the side rail instead.
export function OwnProfileLink({ community, viewer, back }: { community: string; viewer: Pick<Viewer, 'userId' | 'username' | 'icon'>; back: string }) {
  return (
    <Link
      href={`/${community}/profiles/${viewer.userId}?back=${encodeURIComponent(back)}`}
      aria-label={t.chats.yourProfile}
      title={t.chats.yourProfile}
      className="inline-flex size-11 items-center justify-center rounded-full hover:bg-hover rail:hidden"
    >
      <Avatar name={viewer.username} seed={viewer.userId} size="sm" src={viewer.icon} />
    </Link>
  )
}
