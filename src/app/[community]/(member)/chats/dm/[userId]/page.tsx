import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { RouteSkeleton } from '@/app/[community]/loading'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { getViewer } from '@/features/auth/queries'
import { ChatThread } from '@/features/chats/components/ChatThread'
import { findDm } from '@/features/chats/queries'
import type { ChatRules } from '@/features/chats/types'
import { getCommunity } from '@/features/communities/queries'
import { getProfile } from '@/features/profiles/queries'
import { backFrom, withBack } from '@/lib/back'

// Every "DM" button lands here: the existing DM with that person, or an empty one that is made
// when the first message is sent (open_dm). E.g. the community admin writing to an applicant.
export default function NewDmPage(props: PageProps<'/[community]/chats/dm/[userId]'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <NewDmContent {...props} />
    </Suspense>
  )
}

async function NewDmContent({ params, searchParams }: PageProps<'/[community]/chats/dm/[userId]'>) {
  const { community, userId } = await params
  const viewer = await getViewer(community)
  if (!viewer) redirect(`/${community}/login`)
  if (viewer.role === 'pending' || userId === viewer.userId) redirect(`/${community}/chats`)

  // Opened from a profile: Back returns there, also once the DM exists (client feedback 261219).
  const chats = `/${community}/chats`
  const backHref = backFrom((await searchParams).back, community, chats)
  const openedFrom = backHref === chats ? undefined : backHref
  const [existing, profile, info] = await Promise.all([findDm(community, userId), getProfile(community, userId), getCommunity(community)])
  if (existing) redirect(openedFrom ? withBack(`${chats}/${existing}`, openedFrom) : `${chats}/${existing}`)
  if (!profile || !info) notFound()

  // A new DM: the first post (text or a picture) makes it; nothing to react to or comment on yet.
  const rules: ChatRules = { post: true, comment: false, react: false, edit: false, remove: false, images: true }

  return (
    <div className="flex h-app w-full flex-col bg-canvas">
      <ScreenHeader title={profile.username} backHref={backHref} />
      <ChatThread
        key={userId}
        community={community}
        communityId={info.id}
        chatId={null}
        dmUserId={userId}
        group={false}
        initial={[]}
        hasOlder={false}
        statuses={{}}
        viewerId={viewer.userId}
        viewerIcon={viewer.icon}
        isAdmin={false}
        notifyApplicant={viewer.role === 'admin'}
        rules={rules}
        backHref={`/${community}/chats/dm/${userId}`}
        openedFrom={openedFrom}
      />
    </div>
  )
}
