import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { RouteSkeleton } from '@/app/[community]/loading'
import { ScreenHeader } from '@/components/ui/ScreenHeader'
import { ChangePassword } from '@/features/auth/components/ChangePassword'
import { getViewer } from '@/features/auth/queries'
import { t } from '@/lib/i18n'

export default function ChangePasswordPage(props: PageProps<'/[community]/account/password'>) {
  return (
    <Suspense fallback={<RouteSkeleton />}>
      <ChangePasswordContent {...props} />
    </Suspense>
  )
}

// Members and applicants alike can change their password (client feedback 261208).
async function ChangePasswordContent({ params }: PageProps<'/[community]/account/password'>) {
  const { community } = await params
  const viewer = await getViewer(community)
  if (!viewer) redirect(`/${community}/login`)

  return (
    <div className="min-h-app w-full bg-canvas">
      <ScreenHeader title={t.changePassword.title} backHref={`/${community}/profiles/${viewer.userId}`} />
      <main className="mx-auto w-full max-w-md px-5 py-6">
        <ChangePassword community={community} />
      </main>
    </div>
  )
}
