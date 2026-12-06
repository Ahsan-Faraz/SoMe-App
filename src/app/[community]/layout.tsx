import { Suspense } from 'react'
import type { Metadata } from 'next'
import { ThemeDefault } from '@/components/ThemeDefault'
import { getCommunity } from '@/features/communities/queries'

// Each community shows under its own name (D30): the browser tab, the home screen ("Add to Home
// Screen" on iOS) and the installed app (its manifest). The community row is cached.
export async function generateMetadata({ params }: LayoutProps<'/[community]'>): Promise<Metadata> {
  const { community } = await params
  const info = await getCommunity(community)
  if (!info) return {}
  return {
    title: info.name,
    appleWebApp: { capable: true, title: info.name, statusBarStyle: 'default' },
    manifest: `/${info.slug}/manifest.webmanifest`,
  }
}

export default function CommunityLayout({ children, params }: LayoutProps<'/[community]'>) {
  return (
    <>
      {children}
      <Suspense fallback={null}>
        <CommunityTheme params={params} />
      </Suspense>
    </>
  )
}

// The community's default colour scheme (client feedback 261205), from the cached community row.
async function CommunityTheme({ params }: { params: LayoutProps<'/[community]'>['params'] }) {
  const { community } = await params
  const info = await getCommunity(community)
  return info ? <ThemeDefault community={info.slug} scheme={info.colorScheme} /> : null
}
