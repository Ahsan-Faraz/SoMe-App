import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { Screen } from '@/components/ui/Screen'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { LogoutButton } from '@/features/auth/components/LogoutButton'
import { getViewer } from '@/features/auth/queries'
import { getCommunity } from '@/features/communities/queries'
import { getProfileSchema } from '@/features/fields/queries'
import { listMyAdminGroups } from '@/features/groups/queries'
import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import { LikeButton } from '@/features/profiles/components/LikeButton'
import { ProfileIcon } from '@/features/profiles/components/ProfileIcon'
import { ProfileActions } from '@/features/profiles/components/ProfileActions'
import { ProfileView } from '@/features/profiles/components/ProfileView'
import { ViewPing } from '@/features/profiles/components/ViewPing'
import { t } from '@/lib/i18n'
import { getProfile, getProfileSocial } from '@/features/profiles/queries'
import { backFrom, withBack } from '@/lib/back'
import { RouteSkeleton } from '../../../loading'

export default function ProfilePage(props: PageProps<'/[community]/profiles/[userId]'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <ProfileContent {...props} />
    </Suspense>
  )
}

async function ProfileContent({ params, searchParams }: PageProps<'/[community]/profiles/[userId]'>) {
  const { community, userId } = await params
  const [viewer, info] = await Promise.all([getViewer(community), getCommunity(community)])
  if (!viewer || !info) redirect(`/${community}/login`)

  // "+" is for the community admin and for group admins (their own groups only, client feedback 261208).
  // Your likes and views, or the like button (client feedback 261214), come in the same parallel batch.
  const [profile, schema, adminGroups, social] = await Promise.all([
    getProfile(community, userId),
    getProfileSchema(info.id),
    viewer.role === 'member' ? listMyAdminGroups(community) : [],
    viewer.role === 'pending' ? null : getProfileSocial(info.id, userId),
  ])
  if (!profile) {
    // Applicants see only their own profile (the database returns no other): back to their application.
    if (viewer.role === 'pending') redirect(`/${community}/pending`)
    notFound()
  }

  const query = await searchParams
  const section = first(query.section)
  const backHref = backFrom(query.back, community, viewer.role === 'pending' ? `/${community}/pending` : `/${community}/profiles`)

  const self = `/${community}/profiles/${profile.id}`
  // Opened with a back link (a chat, another profile): keep it, so Back from a linked profile and then
  // Back again still lead where you started.
  const here = backHref === `/${community}/profiles` ? self : withBack(self, backHref)

  return (
    <Screen
      header={
        <ScreenHeader
          title={profile.username}
          backHref={backHref}
          leading={<ProfileIcon name={profile.username} userId={profile.id} icon={schema.builtins.photo ? profile.photo : null} owner={profile.own && schema.builtins.photo ? { slug: community, communityId: info.id, userId: profile.id } : null} />}
          right={
            profile.own ? (
              // Client feedback 261219.
              <LogoutButton community={community} className="inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-hover" />
            ) : (
              <Link
                href={`${self}/notes?back=${encodeURIComponent(self)}`}
                aria-label={t.profiles.notes}
                title={t.profiles.notes}
                className="inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-hover"
              >
                <Icon name="star" className="size-6" />
              </Link>
            )
          }
        />
      }
      footer={
        <ProfileActions
          community={community}
          profile={profile}
          here={here}
          isAdmin={viewer.role === 'admin' || adminGroups.length > 0}
          like={social && !profile.own ? <LikeButton community={community} userId={profile.id} iLike={social.iLike} likesMe={social.likesMe} texts={schema.likeTexts} /> : null}
        />
      }
    >
      {profile.own ? null : <ViewPing communityId={info.id} userId={profile.id} />}
      <ProfileView community={community} communityId={info.id} profile={profile} schema={schema} section={section} here={here} social={social} />
    </Screen>
  )
}

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null
}
