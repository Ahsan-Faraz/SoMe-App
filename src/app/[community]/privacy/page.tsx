import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { CookieSettingsButton } from '@/components/CookieConsent'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { Markdown } from '@/components/ui/Markdown'
import { getCommunity, getLegalTexts } from '@/features/communities/queries'
import { backFrom } from '@/lib/back'
import { privacyEn } from '@/lib/i18n/privacy.en'
import { RouteSkeleton } from '../loading'

// Privacy terms, linked from the start page and the cookie banner. Public: no login needed.
// The community's own text (client feedback 261219), or the built-in one.
export default function PrivacyPage(props: PageProps<'/[community]/privacy'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <PrivacyContent {...props} />
    </Suspense>
  )
}

async function PrivacyContent({ params, searchParams }: PageProps<'/[community]/privacy'>) {
  const { community: slug } = await params
  const back = backFrom((await searchParams).back, slug, `/${slug}`)
  const [community, own] = await Promise.all([getCommunity(slug), getLegalTexts(slug)])
  if (!community) notFound()

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={privacyEn.title} backHref={back} />
      <main className="mx-auto grid max-w-2xl gap-6 px-5 py-6 pb-16 text-[16px] leading-relaxed sm:px-8">
        {own.privacy ? (
          <Markdown text={own.privacy} />
        ) : (
          <>
            <p className="text-ink-soft">{privacyEn.intro(community.name)}</p>
            {privacyEn.sections.map((section) => (
              <section key={section.title}>
                <h2 className="text-[17px] font-bold">{section.title}</h2>
                <p className="mt-1 text-ink-soft">{section.body}</p>
              </section>
            ))}
          </>
        )}
        <CookieSettingsButton className="h-11 w-fit rounded-xl bg-rail px-4 text-[15px] font-semibold text-ink hover:bg-soft-hover" />
      </main>
    </div>
  )
}
