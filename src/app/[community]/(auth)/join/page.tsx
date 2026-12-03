import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { AuthShell } from '@/features/auth/components/AuthAside'
import { JoinForm } from '@/features/auth/components/JoinForm'
import { getViewer } from '@/features/auth/queries'
import { getCommunity } from '@/features/communities/queries'
import { getProfileSchema } from '@/features/fields/queries'
import { getUserId } from '@/lib/auth/dal'
import { t } from '@/lib/i18n'
import { RouteSkeleton } from '../../loading'

export default function JoinPage(props: PageProps<'/[community]/join'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <JoinContent {...props} />
    </Suspense>
  )
}

async function JoinContent({ params }: PageProps<'/[community]/join'>) {
  const { community: slug } = await params
  const [community, viewer, userId] = await Promise.all([getCommunity(slug), getViewer(slug), getUserId()])
  if (!community) notFound()
  // Logged in on this domain (from /communities, or another community here): an account here
  // already opens it; otherwise only a username for this community and the consents.
  if (viewer) redirect(viewer.role === 'pending' ? `/${slug}/pending` : `/${slug}/chats`)
  // Every application needs a Status, and the admin makes them in the profile builder: until then
  // nobody could finish joining, so say so instead of opening a form that ends in a dead end.
  // Cached per community and refreshed when the admin saves the lists (fieldsTag); only this yes/no
  // leaves the server, so a visitor sees nothing of the schema.
  const open = (await getProfileSchema(community.id)).statuses.some((status) => status.active)

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={t.join.title} backHref={`/${slug}`} right={<ThemeToggle className="inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-hover" />} />
      <AuthShell community={community} src={community.aboutSrc} alt={t.start.aboutAlt} title={t.join.heading}>
        {open ? (
          <JoinForm
            community={slug}
            communityName={community.name}
            privacyVersion={community.privacyVersion}
            requireAge18={community.requireAge18}
            signedIn={!!userId}
          />
        ) : (
          <p className="text-[16px] text-ink-soft">{t.join.notOpen}</p>
        )}
      </AuthShell>
    </div>
  )
}
