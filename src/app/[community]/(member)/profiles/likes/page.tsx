import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { RouteSkeleton } from '@/app/[community]/loading'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { getViewer } from '@/features/auth/queries'
import { getCommunity } from '@/features/communities/queries'
import { getProfileSchema } from '@/features/fields/queries'
import { MarkSeen } from '@/features/profiles/components/MarkSeen'
import { SocialList } from '@/features/profiles/components/SocialList'
import { listMyLikes } from '@/features/profiles/queries'
import { t } from '@/lib/i18n'

// Your likes list: who liked your profile, newest first, "Match!" where you liked them back.
// Opening it clears its "+" (client feedback 261214).
export default function LikesPage(props: PageProps<'/[community]/profiles/likes'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <LikesContent {...props} />
    </Suspense>
  )
}

async function LikesContent({ params }: PageProps<'/[community]/profiles/likes'>) {
  const { community } = await params
  const [viewer, info] = await Promise.all([getViewer(community), getCommunity(community)])
  if (!viewer || !info) redirect(`/${community}/login`)
  if (viewer.role === 'pending') redirect(`/${community}/pending`)

  const [rows, schema] = await Promise.all([listMyLikes(info.id), getProfileSchema(info.id)])
  // When these rows were read: the list is marked seen only after that (MarkSeen).
  const renderedAt = Date.now()
  const self = `/${community}/profiles/likes`

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={viewer.username} backHref={`/${community}/profiles/${viewer.userId}`} />
      <MarkSeen communityId={info.id} kind="likes" renderedAt={renderedAt} />
      <main className="mx-auto w-full max-w-2xl pb-12">
        <h2 className="px-4 pt-5 pb-2 text-center text-[18px] font-bold">{schema.likeTexts.likedMe}</h2>
        <SocialList community={community} kind="likes" rows={rows} self={self} texts={schema.likeTexts} empty={t.likes.noLikes} />
      </main>
    </div>
  )
}
