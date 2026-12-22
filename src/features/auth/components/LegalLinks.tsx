import Link from 'next/link'
import type { Community } from '@/features/communities/types'
import { t } from '@/lib/i18n'
import { termsHref } from '@/lib/sites'

// Under the login and join forms, as at the bottom of the start page (client feedback 261212): the
// privacy terms and the terms of use. The community admin writes both ("Terms and privacy", 261219);
// without own terms, theirl.net links to the WordPress page /terms (lib/sites.ts).
export function LegalLinks({ community }: { community: Pick<Community, 'site' | 'slug' | 'domain' | 'ownTerms'> }) {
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
