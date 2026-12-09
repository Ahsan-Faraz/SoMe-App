import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { getViewer } from '@/features/auth/queries'
import { getCommunity } from '@/features/communities/queries'
import { GroupForm } from '@/features/groups/components/GroupForm'
import { GroupPicture } from '@/features/groups/components/GroupPicture'
import { getGroupIcon, getGroupSettings } from '@/features/groups/queries'
import { t } from '@/lib/i18n'
import { RouteSkeleton } from '../../../loading'

export default function GroupPage(props: PageProps<'/[community]/groups/[groupId]'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <GroupContent {...props} />
    </Suspense>
  )
}

async function GroupContent({ params }: PageProps<'/[community]/groups/[groupId]'>) {
  const { community, groupId } = await params
  const viewer = await getViewer(community)
  if (!viewer) redirect(`/${community}/login`)
  if (viewer.role === 'pending') redirect(`/${community}/pending`)

  // The group admin or the community admin; null for anyone else.
  const [settings, icon, info] = await Promise.all([getGroupSettings(community, groupId), getGroupIcon(community, groupId), getCommunity(community)])
  if (!settings || !info) notFound()
  const { group, infos } = settings

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={group.name} backHref={`/${community}/chats/${group.id}/info`} />
      <div className="px-4 pt-4 sm:px-8 min-[64rem]:px-12">
        <GroupPicture community={community} communityId={info.id} groupId={group.id} name={group.name} icon={icon} />
      </div>
      <GroupForm key={JSON.stringify(settings)} community={community} group={group} infos={infos} />
    </div>
  )
}
