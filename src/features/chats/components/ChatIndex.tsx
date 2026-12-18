import Link from 'next/link'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Icon } from '@/components/ui/Icon'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import type { Viewer } from '@/features/auth/types'
import { OwnProfileLink } from '@/features/profiles/components/OwnProfileLink'
import { t } from '@/lib/i18n'
import type { ChatListItem } from '../types'
import { ChatList } from './ChatList'

const iconButton =
  'inline-flex size-10 items-center justify-center rounded-full text-ink hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent'

export function ChatIndex({
  community,
  viewer,
  communityId,
  chats,
  now,
  groupAdmin,
  pane = false,
}: {
  community: string
  viewer: Viewer
  communityId: string
  chats: ChatListItem[]
  now: number
  groupAdmin: boolean // admin of at least one group: the shield, for "Group applications" (client feedback 261208)
  pane?: boolean
}) {
  return (
    <>
      {/* The same header as Profiles and Ads: your icon, the title in the middle (client feedback 261204). */}
      <ScreenHeader
        title={t.chats.title}
        leading={pane ? undefined : <OwnProfileLink community={community} communityId={communityId} viewer={viewer} back={`/${community}/chats`} />}
        right={
          <span className="flex items-center">
            {pane ? null : <ThemeToggle className={`${iconButton} rail:hidden`} />}
            {viewer.role === 'admin' || groupAdmin ? (
              <Link href={`/${community}/admin`} aria-label={viewer.role === 'admin' ? t.chats.communityAdmin : t.admin.groupAdmin} title={viewer.role === 'admin' ? t.chats.communityAdmin : t.admin.groupAdmin} className={iconButton}>
                <Icon name="shield" className="size-[22px]" />
              </Link>
            ) : null}
            {viewer.role === 'admin' || viewer.canCreateGroups ? (
              <Link href={`/${community}/groups/new`} aria-label={t.chats.newGroup} title={t.chats.newGroup} className={iconButton}>
                <Icon name="usersPlus" className="size-[22px]" />
              </Link>
            ) : null}
            <Link href={`/${community}/chats/new`} aria-label={t.chats.newChat} title={t.chats.newChat} className={iconButton}>
              <Icon name="plus" className="size-6" />
            </Link>
          </span>
        }
      />
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <ChatList community={community} communityId={communityId} chats={chats} now={now} />
      </div>
    </>
  )
}
