import { Suspense, type ReactNode } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ThemeToggle } from '@/components/ThemeToggle'
import { buttonClass } from '@/components/ui/Button'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { AuthShell } from '@/features/auth/components/AuthAside'
import { JoinForm } from '@/features/auth/components/JoinForm'
import { LegalLinks } from '@/features/auth/components/LegalLinks'
import { LogoutButton } from '@/features/auth/components/LogoutButton'
import { getViewer } from '@/features/auth/queries'
import { getCommunity } from '@/features/communities/queries'
import type { Community } from '@/features/communities/types'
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
  // Logged in on this domain with an account here: Join always makes a new user (client feedback
  // 261204), so it says who you are and offers to log out; Login is the way back to your account.
  // Logged in without an account here (from /communities): only a username and the consents.
  if (viewer) {
    return (
      <JoinFrame slug={slug} community={community}>
        <div className="grid gap-4 text-[16px]">
          <p>{t.join.signedInAs(viewer.username, community.name)}</p>
          <p className="text-ink-soft">{t.join.logoutForNew}</p>
          <LogoutButton community={slug} to={`/${slug}/join`} withLabel className={`${buttonClass('primary')} gap-2`} />
          <Link href={viewer.role === 'pending' ? `/${slug}/pending` : `/${slug}/chats`} className={buttonClass('secondary')}>
            {viewer.role === 'pending' ? t.join.openApplication : t.join.openChats}
          </Link>
        </div>
      </JoinFrame>
    )
  }
  // Every application needs a Status, and the admin makes them in the profile builder: until then
  // nobody could finish joining, so say so instead of opening a form that ends in a dead end.
  // Cached per community and refreshed when the admin saves the lists (fieldsTag); only this yes/no
  // leaves the server, so a visitor sees nothing of the schema.
  const open = (await getProfileSchema(community.id)).statuses.some((status) => status.active)

  return (
    <JoinFrame slug={slug} community={community}>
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
    </JoinFrame>
  )
}

// The join page's header and frame, around the form or the logged-in notice.
function JoinFrame({ slug, community, children }: { slug: string; community: Community; children: ReactNode }) {
  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={t.join.title} backHref={`/${slug}`} right={<ThemeToggle className="inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-hover" />} />
      <AuthShell community={community} src={community.heroSrc} alt={community.heroUploaded ? '' : t.start.heroAlt(community.name)} title={t.join.heading}>
        {children}
        <LegalLinks community={community} />
      </AuthShell>
    </div>
  )
}
