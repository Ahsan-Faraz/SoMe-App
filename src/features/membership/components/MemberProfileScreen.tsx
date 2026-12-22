import { notFound } from 'next/navigation'
import { Screen } from '@/components/ui/Screen'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import type { Viewer } from '@/features/auth/types'
import { getCommunity } from '@/features/communities/queries'
import { getProfileSchema } from '@/features/fields/queries'
import { ProfileActions } from '@/features/profiles/components/ProfileActions'
import { ProfileView } from '@/features/profiles/components/ProfileView'
import { getProfile } from '@/features/profiles/queries'
import { withBack } from '@/lib/back'
import { getMemberRecord } from '../queries'
import type { Scope } from '../types'
import { ApproveButton, MemberPanel } from './MemberPanel'
import { ScopeTitle } from './RosterScreen'

// A21 (community admin) / A22 (group admin): the usual profile, then this scope's application
// and member data, then Approve while it is an application. Linked profiles open this same view.
export async function MemberProfileScreen({
  community,
  viewer,
  scope,
  userId,
  base,
  backHref,
}: {
  community: string
  viewer: Viewer
  scope: Scope
  userId: string
  base: string // this screen's path without the user id
  backHref: string
}) {
  const info = await getCommunity(community)
  if (!info) notFound()
  const [profile, record, schema] = await Promise.all([
    getProfile(community, userId),
    getMemberRecord(community, scope, userId),
    getProfileSchema(info.id),
  ])
  if (!profile) notFound()

  const here = backHref === base ? `${base}/${userId}` : withBack(`${base}/${userId}`, backHref)
  const scopeRef = { kind: scope.kind, id: scope.id, stateLabels: scope.stateLabels }

  return (
    <Screen
      header={<ScreenHeader title={<ScopeTitle scope={scope.name} title={profile.username} />} backHref={backHref} />}
      footer={
        <ProfileActions
          community={community}
          profile={profile}
          isAdmin
          here={here}
          groupsBack={backHref}
          top={record ? <ApproveButton community={community} scope={scopeRef} seed={record} /> : null}
        />
      }
    >
      <ProfileView
        community={community}
        communityId={info.id}
        profile={profile}
        schema={schema}
        section={null}
        linkBase={base}
        here={here}
        admin={record ? <MemberPanel community={community} scope={scopeRef} seed={record} statusId={profile.statusId} statuses={schema.statuses} /> : null}
      />
    </Screen>
  )
}
