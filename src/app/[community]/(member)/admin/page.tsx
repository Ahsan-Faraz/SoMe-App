import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { RouteSkeleton } from '@/app/[community]/loading'
import { BigLink } from '@/components/ui/BigLink'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { requireMember } from '@/features/auth/queries'
import { listMyAdminGroups } from '@/features/groups/queries'
import { isPlatformAdmin } from '@/features/platform/queries'
import { t } from '@/lib/i18n'

// A19: community admin menu. A group admin who is not a community admin sees only "Group
// applications" (client feedback 261208).
export default function CommunityAdminPage(props: PageProps<'/[community]/admin'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <CommunityAdminContent {...props} />
    </Suspense>
  )
}

async function CommunityAdminContent({ params }: PageProps<'/[community]/admin'>) {
  const { community } = await params
  const [viewer, groups, platformAdmin] = await Promise.all([requireMember(community), listMyAdminGroups(community), isPlatformAdmin()])
  const admin = viewer.role === 'admin'
  if (!admin && groups.length === 0) redirect(`/${community}/chats`)
  const base = `/${community}/admin`
  const open = groups.reduce((sum, group) => sum + group.open, 0)

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={admin ? t.chats.communityAdmin : t.admin.groupAdmin} backHref={`/${community}/chats`} />
      <nav aria-label={admin ? t.chats.communityAdmin : t.admin.groupAdmin} className="mx-auto grid max-w-xl grid-cols-1 gap-2 px-4 py-6 sm:px-8">
        {admin ? (
          <>
            <BigLink href={`${base}/applications`} icon="inbox" label={t.admin.applications} />
            <BigLink href={`${base}/members`} icon="users" label={t.admin.members} />
            <BigLink href={`${base}/stats`} icon="chart" label={t.admin.statistics} />
            <BigLink href={`${base}/fields`} icon="pencil" label={t.admin.builder} />
            <BigLink href={`${base}/settings`} icon="info" label={t.admin.settings} />
            <BigLink href={`${base}/legal`} icon="info" label={t.legal.title} />
          </>
        ) : null}
        {groups.length ? <BigLink href={`${base}/groups`} icon="users" label={t.admin.groupApplications} detail={open ? String(open) : undefined} /> : null}
        {admin && platformAdmin ? <BigLink href={`/platform?back=${encodeURIComponent(`/${community}/admin`)}`} icon="shield" label={t.admin.platform} /> : null}
      </nav>
    </div>
  )
}
