import Link from 'next/link'
import type { Community } from '@/features/communities/types'
import { t } from '@/lib/i18n'
import { termsHref } from '@/lib/sites'

// Under the login and join forms, as at the bottom of the start page (client feedback 261212): the
// privacy terms, and the terms of use, which on theirl.net are the WordPress page /terms (easy to edit
// there, lib/sites.ts). The privacy terms stay in the app: members agree to a version of them.
export function LegalLinks({ community }: { community: Pick<Community, 'site' | 'slug' | 'domain'> }) {
  return (
    <p className="mt-8 flex justify-center gap-6 border-t border-line pt-5 text-[14px]">
      <Link href={`/${community.slug}/privacy`} className="font-semibold text-accent hover:underline">
        {t.start.privacy}
      </Link>
      <a href={termsHref(community)} className="font-semibold text-accent hover:underline">
        {t.start.terms}
      </a>
    </p>
  )
}
