import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { Markdown } from '@/components/ui/Markdown'
import { getCommunity, getLegalTexts } from '@/features/communities/queries'
import { backFrom } from '@/lib/back'
import { termsEn } from '@/lib/i18n/terms.en'
import { termsHref } from '@/lib/sites'
import { RouteSkeleton } from '../loading'

// Terms of use, linked from the start page next to the privacy terms. Public: no login needed.
// The community's own text (client feedback 261219); without one a placeholder, or on a main domain
// with WordPress terms (lib/sites.ts) that page instead.
export default function TermsPage(props: PageProps<'/[community]/terms'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <TermsContent {...props} />
    </Suspense>
  )
}

async function TermsContent({ params, searchParams }: PageProps<'/[community]/terms'>) {
  const { community: slug } = await params
  const back = backFrom((await searchParams).back, slug, `/${slug}`)
  const [community, own] = await Promise.all([getCommunity(slug), getLegalTexts(slug)])
  if (!community) notFound()
  const elsewhere = termsHref(community)
  if (elsewhere !== `/${slug}/terms`) redirect(elsewhere)

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={termsEn.title} backHref={back} />
      <main className="mx-auto grid max-w-2xl gap-6 px-5 py-6 pb-16 text-[16px] leading-relaxed sm:px-8">
        {own.terms ? (
          <Markdown text={own.terms} />
        ) : (
          <>
            <p className="text-ink-soft">{termsEn.intro(community.name)}</p>
            {termsEn.sections.map((section) => (
              <section key={section.title}>
                <h2 className="text-[17px] font-bold">{section.title}</h2>
                <p className="mt-1 text-ink-soft">{section.body}</p>
              </section>
            ))}
          </>
        )}
      </main>
    </div>
  )
}
