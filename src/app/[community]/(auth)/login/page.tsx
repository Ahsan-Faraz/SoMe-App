import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { AuthShell } from '@/features/auth/components/AuthAside'
import { LegalLinks } from '@/features/auth/components/LegalLinks'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { getCommunity } from '@/features/communities/queries'
import { t } from '@/lib/i18n'
import { RouteSkeleton } from '../../loading'

export default function LoginPage(props: PageProps<'/[community]/login'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <LoginContent {...props} />
    </Suspense>
  )
}

async function LoginContent({ params }: PageProps<'/[community]/login'>) {
  const { community: slug } = await params
  const community = await getCommunity(slug)
  if (!community) notFound()

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={t.login.title} backHref={`/${slug}`} right={<ThemeToggle className="inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-hover" />} />
      <AuthShell community={community} src={community.heroSrc} alt={community.heroUploaded ? '' : t.start.heroAlt(community.name)} title={t.login.heading}>
        <LoginForm community={slug} />
        <LegalLinks community={community} />
      </AuthShell>
    </div>
  )
}
