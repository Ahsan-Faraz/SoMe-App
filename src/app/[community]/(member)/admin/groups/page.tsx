import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { RouteSkeleton } from '@/app/[community]/loading'
import { BigLink } from '@/components/ui/BigLink'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { requireMember } from '@/features/auth/queries'
import { listMyAdminGroups } from '@/features/groups/queries'
import { t } from '@/lib/i18n'

// "Group applications" (client feedback 261208): the groups you are admin of that have open
// applications. Each opens that group's applications list, where you approve.
export default function GroupApplicationsListPage(props: PageProps<'/[community]/admin/groups'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <Content {...props} />
    </Suspense>
  )
}

async function Content({ params }: PageProps<'/[community]/admin/groups'>) {
  const { community } = await params
  const [, groups] = await Promise.all([requireMember(community), listMyAdminGroups(community)])
  if (groups.length === 0) redirect(`/${community}/chats`)
  const open = groups.filter((group) => group.open > 0)

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={t.admin.groupApplications} backHref={`/${community}/admin`} />
      <div className="mx-auto grid max-w-xl grid-cols-1 gap-2 px-4 py-6 sm:px-8">
        <p className="px-1 text-[14px] text-muted">{t.admin.groupApplicationsHint}</p>
        {open.length ? (
          open.map((group) => (
            <BigLink
              key={group.id}
              href={`/${community}/groups/${group.id}/applications`}
              icon="inbox"
              label={group.name}
              detail={t.admin.openApplications(group.open)}
            />
          ))
        ) : (
          <p className="rounded-2xl bg-sunken p-4 text-[15px] text-ink-soft">{t.admin.noGroupApplications}</p>
        )}
      </div>
    </div>
  )
}
