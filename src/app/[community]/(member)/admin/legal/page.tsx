import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { RouteSkeleton } from '@/app/[community]/loading'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { requireAdmin } from '@/features/auth/queries'
import { LegalTextsForm } from '@/features/communities/components/LegalTextsForm'
import { getCommunity, getLegalTexts } from '@/features/communities/queries'
import { t } from '@/lib/i18n'
import { privacyEn } from '@/lib/i18n/privacy.en'

// Terms of use and privacy terms of this community, from the admin menu (client feedback 261219).
export default function LegalTextsPage(props: PageProps<'/[community]/admin/legal'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <LegalTextsContent {...props} />
    </Suspense>
  )
}

async function LegalTextsContent({ params }: PageProps<'/[community]/admin/legal'>) {
  const { community } = await params
  const [, info, texts] = await Promise.all([requireAdmin(community), getCommunity(community), getLegalTexts(community)])
  if (!info) notFound()
  const privacyDefault = [privacyEn.intro(info.name), ...privacyEn.sections.map((section) => `## ${section.title}\n${section.body}`)].join('\n\n')

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={t.legal.title} backHref={`/${community}/admin`} />
      <LegalTextsForm community={community} initial={texts} privacyDefault={privacyDefault} />
    </div>
  )
}
