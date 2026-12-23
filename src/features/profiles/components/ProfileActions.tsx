import Link from 'next/link'
import type { ReactNode } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { dmHref } from '@/features/chats/links'
import { t } from '@/lib/i18n'
import type { Profile } from '../types'

const button = 'flex h-9 flex-1 items-center justify-center gap-2 rounded-xl bg-rail text-[15px] font-semibold hover:bg-soft-hover'

// A3/B1 bottom bar — fixed, not scrolling: DM (not on your own profile), then Albums · + · Ads, then
// the like button. Kept low, so the profile gets the room (client feedback 261219).
// DM opens the existing DM, or starts one (so an admin can always write to an applicant).
// "+" = add this person to groups: the community admin, or a group admin (to the groups they run).
export function ProfileActions({
  community,
  profile,
  isAdmin,
  top,
  like,
  barBelow = false,
  groupsBack,
  here,
}: {
  community: string
  profile: Pick<Profile, 'id' | 'username' | 'own'>
  isAdmin: boolean
  // A21/A22: Approve sits above DM.
  top?: ReactNode
  // The like button, on someone else's profile.
  like?: ReactNode
  // Browse mode has its stars below this bar, which keep clear of the phone's bottom edge instead.
  barBelow?: boolean
  // Where Back on the "+" screen goes; the profile when left out. From an application: its list.
  groupsBack?: string
  // This screen, with its own back link: where the DM's Back returns.
  here: string
}) {
  const base = `/${community}/profiles/${profile.id}`
  return (
    <nav aria-label={profile.username} className={`shrink-0 border-t border-line bg-canvas px-4 pt-2 ${barBelow ? 'pb-2' : 'pb-[max(0.5rem,env(safe-area-inset-bottom))]'}`}>
      <div className="mx-auto grid max-w-xl gap-1.5">
        {top}
        {profile.own ? null : (
          <Link href={dmHref(community, profile.id, here)} className={`${buttonClass('primary')} h-9! text-[15px]!`}>
            <Icon name="chatSolid" className="mr-2 size-5" />
            {t.profiles.dm}
          </Link>
        )}
        <div className="flex items-center gap-2">
          <Link href={`${base}/albums`} className={button}>
            <Icon name="image" className="size-5" />
            {t.profiles.albums}
          </Link>
          {isAdmin && !profile.own ? (
            <Link href={groupsBack ? `${base}/groups?back=${encodeURIComponent(groupsBack)}` : `${base}/groups`} aria-label={t.profiles.addToGroups} title={t.profiles.addToGroups} className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-white hover:bg-accent-hover">
              <Icon name="plus" className="size-5" />
            </Link>
          ) : null}
          <Link href={`${base}/ads`} className={button}>
            <Icon name="megaphone" className="size-5" />
            {t.profiles.ads}
          </Link>
        </div>
        {/* Browse mode: clear of the arrows just below, which were easy to miss (client feedback 261223). */}
        {like && barBelow ? <div className="mx-12">{like}</div> : like}
      </div>
    </nav>
  )
}
