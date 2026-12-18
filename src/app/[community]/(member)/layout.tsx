import { Suspense } from 'react'
import { TabRail } from '@/components/TabRail'
import { ActivityPing } from '@/features/auth/components/ActivityPing'
import { getViewer } from '@/features/auth/queries'
import { getCommunity } from '@/features/communities/queries'

export default function MemberLayout({ children, params }: LayoutProps<'/[community]'>) {
  return (
    <div className="min-h-app w-full bg-canvas rail:grid rail:h-app rail:grid-cols-[auto_minmax(0,1fr)] rail:overflow-hidden">
      <Suspense fallback={<div className="hidden rail:block" />}>
        <MemberNav params={params} />
      </Suspense>
      <div className="relative min-h-app min-w-0 rail:h-app rail:overflow-y-auto">{children}</div>
    </div>
  )
}

async function MemberNav({ params }: { params: LayoutProps<'/[community]'>['params'] }) {
  const { community } = await params
  const [viewer, info] = await Promise.all([getViewer(community), getCommunity(community)])
  return (
    <>
      {viewer && viewer.role !== 'pending' ? <ActivityPing community={community} /> : null}
      <TabRail
        community={community}
        communityId={viewer && viewer.role !== 'pending' && info ? info.id : null}
        communityName={info?.name ?? ''}
        userId={viewer?.userId ?? null}
        username={viewer?.username ?? null}
      />
    </>
  )
}
