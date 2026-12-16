import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { BottomNav } from '@/components/BottomNav'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { PublishAdLink } from '@/features/ads/components/PublishAdLink'
import { AdsFilterButton } from '@/features/ads/components/AdFilterForm'
import { AdList } from '@/features/ads/components/AdList'
import { adFilterCount, adFilterKey } from '@/features/ads/filter'
import { searchAds } from '@/features/ads/queries'
import { getViewer } from '@/features/auth/queries'
import { OwnProfileLink } from '@/features/profiles/components/OwnProfileLink'
import { t } from '@/lib/i18n'
import { RouteSkeleton } from '../../loading'

export default function AdsPage(props: PageProps<'/[community]/ads'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <AdsContent {...props} />
    </Suspense>
  )
}

async function AdsContent({ params }: PageProps<'/[community]/ads'>) {
  const { community } = await params
  const viewer = await getViewer(community)
  if (!viewer) redirect(`/${community}/login`)
  if (viewer.role === 'pending') redirect(`/${community}/pending`)
  // A6: the first page through the saved filter (search_ads), its thumbnails signed.
  const search = await searchAds(community)
  if (!search) redirect(`/${community}/login`)

  return (
    <div className="flex h-app w-full flex-col bg-canvas">
      <main className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <ScreenHeader
          title={t.ads.title}
          leading={<OwnProfileLink community={community} communityId={search.communityId} viewer={viewer} back={`/${community}/ads`} />}
          right={
            <span className="flex">
              <ThemeToggle className="inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-hover rail:hidden" />
              <AdsFilterButton community={community} count={adFilterCount(search.filter)} />
              <PublishAdLink community={community} />
            </span>
          }
        />
        {/* A new saved filter starts the list over. */}
        <AdList key={adFilterKey(search.filter)} community={community} cards={search.cards} paged />
      </main>
      <BottomNav community={community} active="ads" />
    </div>
  )
}
