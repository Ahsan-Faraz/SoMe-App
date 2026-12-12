import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getViewer } from '@/features/auth/queries'
import { ChatIndex } from '@/features/chats/components/ChatIndex'
import { listChats } from '@/features/chats/queries'
import { listMyAdminGroups } from '@/features/groups/queries'

export default function ChatsLayout({ children, params }: LayoutProps<'/[community]/chats'>) {
  return (
    <div className="split:grid split:h-full split:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] split:overflow-hidden">
      <Suspense fallback={null}>
        <DesktopChats params={params} />
      </Suspense>
      <div className="relative min-h-app min-w-0 split:h-full split:overflow-y-auto">{children}</div>
    </div>
  )
}

async function DesktopChats({ params }: { params: LayoutProps<'/[community]/chats'>['params'] }) {
  const { community } = await params
  const viewer = await getViewer(community)
  if (!viewer) redirect(`/${community}/login`)
  // Applicants have no chat list; they can only open their chat with the admin (see the chat page).
  if (viewer.role === 'pending') return null

  const [list, adminGroups] = await Promise.all([listChats(community), listMyAdminGroups(community)])

  return (
    <aside className="hidden h-full min-h-0 flex-col border-r border-line split:flex">
      <ChatIndex community={community} viewer={viewer} communityId={list.communityId} chats={list.chats} now={Date.now()} groupAdmin={adminGroups.length > 0} pane />
    </aside>
  )
}
