import Link from 'next/link'
import type { ReactNode } from 'react'
import { ThemePicker } from '@/components/ThemePicker'
import { LogoutButton } from '@/features/auth/components/LogoutButton'
import { personKey, profileLayout } from '@/features/fields/schema'
import type { ProfileSchema } from '@/features/fields/types'
import { t } from '@/lib/i18n'
import type { Owner } from '../photo'
import type { Social } from '../social'
import type { Profile } from '../types'
import { InfoRow } from './InfoRow'
import { LikeButton } from './LikeButton'
import { LinkedProfiles } from './LinkedProfiles'
import { Fact, ProfileAnswers, type BuiltinNodes } from './ProfileAnswers'
import { ProfileEditor } from './ProfileEditor'
import { ProfileImage } from './ProfileImage'
import { OwnSocialRows } from './OwnSocialRows'

// A3/B1: one column, in the community's order (the profile builder's "Profile order"), with photos
// full width at their place. At the top, kept low so the main picture comes soon (client feedback
// 261214): the like button (someone else's profile), then Status with the Score, Last activity,
// Likes, and on your own profile Views. "Member since" is at the end.
export function ProfileView({
  community,
  communityId,
  profile,
  schema,
  section,
  linkBase = `/${community}/profiles`,
  here,
  admin,
  social = null,
}: {
  community: string
  communityId: string
  profile: Profile
  schema: ProfileSchema // the community's lists, basic fields, fields and their order
  section: string | null
  // Where linked profiles open: the normal profile, or the same admin view (A21/A22) for that person.
  linkBase?: string
  // This page's address with its back link: where Back on a linked profile returns to.
  here: string
  // A21/A22: the scope's application and member data, under the usual profile.
  admin?: ReactNode
  // The like line (client feedback 261214); null = none (an applicant, a block, the admin screens).
  social?: Social | null
}) {
  const owner: Owner | null = profile.own ? { slug: community, communityId, userId: profile.id } : null
  const status = schema.statuses.find((item) => item.id === profile.statusId)
  const layout = profileLayout(schema, status)
  // The image loads first when it is at the top of the profile (it is then the largest paint).
  const imageFirst = layout.main[0]?.type === 'builtin' && layout.main[0].key === 'photo'

  const texts = schema.likeTexts
  // The Score sits on the Status line when the community shows it.
  const score = schema.builtins.score ? <InfoRow label={`${t.profiles.scoreShort}:`} value={profile.score} /> : null
  const facts = (
    <>
      <InfoRow label={`${t.profiles.latestLogin}:`} value={profile.lastLogin || '—'} />
      {social && owner ? (
        <OwnSocialRows community={community} communityId={communityId} userId={profile.id} initial={social} texts={texts} />
      ) : social ? (
        <InfoRow label={texts.likes} value={social.likes} />
      ) : null}
    </>
  )
  // Basic fields that are not form inputs on your own profile; on someone else's, all of them.
  const nodes: BuiltinNodes = {
    photo: <ProfileImage photo={profile.photo} owner={owner} eager={imageFirst} required={schema.requiredBuiltins.includes('photo')} />,
    links: <LinkedProfiles community={community} userId={profile.id} own={profile.own} canEdit={profile.state === 'approved'} linked={profile.linked} linkBase={linkBase} here={here} />,
    ...(owner
      ? {}
      : {
          lookingFor: <Fact label={t.profiles.lookingFor} value={profile.lookingFor.join(', ') || '—'} />,
          country: <Fact label={t.profiles.country} value={profile.country || '—'} />,
          district: <Fact label={t.profiles.district} value={profile.district || '—'} />,
          place: <Fact label={t.profiles.place} value={profile.place || '—'} />,
        }),
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-5 pt-5 pb-12 sm:px-8 sm:pt-8">
      {owner ? (
        <ProfileEditor owner={owner} profile={profile} lists={schema} facts={facts} statusAside={score} nodes={nodes} />
      ) : (
        <ProfileAnswers
          top={
            <>
              {social ? <LikeButton community={community} userId={profile.id} iLike={social.iLike} likesMe={social.likesMe} texts={texts} /> : null}
              <div className="mb-5 grid gap-0.5 rounded-2xl bg-sunken px-4 py-3">
                <InfoRow label={`${t.profiles.status}:`} value={profile.status || '—'} aside={score} />
                {facts}
              </div>
            </>
          }
          layout={layout}
          nodes={nodes}
          ages={Object.fromEntries(profile.people.map((person) => [personKey(person.substatusId, person.n), person.age]))}
          values={profile.values}
          photoValues={profile.photoValues}
        />
      )}
      {profile.memberSince ? (
        <div className="mt-8 border-t border-line pt-4">
          <InfoRow label={`${t.profiles.memberSince}:`} value={profile.memberSince} />
        </div>
      ) : null}
      {admin ? <div className="mt-8">{admin}</div> : null}
      {section || profile.own ? (
        <div className="mt-8">
          {section ? <p className="mb-4 rounded-xl bg-rail px-4 py-3 text-[16px] font-semibold">{section}</p> : null}
          {profile.own ? <ThemePicker className="sm:max-w-sm" /> : null}
          {profile.own ? (
            <LogoutButton
              community={community}
              withLabel
              className="mt-5 flex h-14 w-full items-center gap-3 rounded-2xl border border-line px-4 text-left text-[16px] font-semibold text-danger hover:bg-hover sm:max-w-xs"
            />
          ) : null}
          {profile.own ? (
            <Link href={`/${community}/account/password`} className="mt-3 block w-fit text-[15px] font-semibold text-muted underline hover:text-ink">
              {t.changePassword.title}
            </Link>
          ) : null}
          {profile.own ? (
            <Link href={`/${community}/account/blocked`} className="mt-3 block w-fit text-[15px] font-semibold text-muted underline hover:text-ink">
              {t.blocked.title}
            </Link>
          ) : null}
          {profile.own ? (
            <Link href={`/${community}/account/delete`} className="mt-3 block w-fit text-[15px] font-semibold text-muted underline hover:text-danger">
              {t.account.title}
            </Link>
          ) : null}
        </div>
      ) : null}
    </main>
  )
}
