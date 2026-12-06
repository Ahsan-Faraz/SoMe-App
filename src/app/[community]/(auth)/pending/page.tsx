import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { getViewer } from '@/features/auth/queries'
import { getAdminChatId } from '@/features/chats/queries'
import { getCommunity } from '@/features/communities/queries'
import { CommunityApplication } from '@/features/membership/components/CommunityApplication'
import { getProfileSchema } from '@/features/fields/queries'
import { getApplicationScreen } from '@/features/membership/queries'
import { getProfile } from '@/features/profiles/queries'
import { missingRequired } from '@/features/profiles/required'
import { t } from '@/lib/i18n'
import { RouteSkeleton } from '../../loading'

// A25: logged in but not approved yet: the community application (client feedback 261204). Before
// sending it lists the profile fields still to fill in; after, it says the application is waiting.
export default function PendingPage(props: PageProps<'/[community]/pending'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <PendingContent {...props} />
    </Suspense>
  )
}

async function PendingContent({ params }: PageProps<'/[community]/pending'>) {
  const { community } = await params
  const viewer = await getViewer(community)
  if (!viewer) redirect(`/${community}/login`)
  if (viewer.role !== 'pending') redirect(`/${community}/chats`)

  // One round trip: the schema (cached per community) comes with the rest, not after it.
  const [info, profile, adminChatId, saved, schema] = await Promise.all([
    getCommunity(community),
    getProfile(community, viewer.userId),
    getAdminChatId(community),
    getApplicationScreen(community),
    getCommunity(community).then((found) => (found ? getProfileSchema(found.id) : null)),
  ])
  if (!info || !profile || !schema) notFound()
  const missing = profile.state === 'applied' ? [] : missingRequired(schema, profile)
  // Direct join: nobody reviews the application, so it asks for no images.
  const requires = info.directJoin ? { ...info.requires, image: false, identity: false } : info.requires

  return (
    <div className="flex h-app w-full flex-col bg-canvas">
      <ScreenHeader title={t.apply.title(info.name)} right={<ThemeToggle className="inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-hover" />} />
      <CommunityApplication
        community={community}
        communityId={info.id}
        applicantId={profile.id}
        texts={info.applicationTexts}
        requires={requires}
        keepImages={info.keepApplicationImages}
        saved={saved}
        missing={missing}
        profileHref={`/${community}/profiles/${viewer.userId}`}
        chatHref={adminChatId ? `/${community}/chats/${adminChatId}` : null}
      />
    </div>
  )
}
