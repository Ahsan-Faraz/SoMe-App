'use server'

import { refresh } from 'next/cache'
import { isUuid } from '@/lib/guards'
import { t } from '@/lib/i18n'
import { USERNAME_MAX, USERNAME_MIN } from '@/lib/limits'
import { requestSite } from '@/lib/sites'
import { deletePrivateFiles } from '@/lib/supabase/private-files'
import { createClient } from '@/lib/supabase/server'
import { HEADLINE_MAX, NAME_MAX, SLUG } from './types'

export type PlatformResult = { error: string } | undefined

// The platform admin's actions (client feedback 261102, 261203). Each is one RPC that checks the
// platform admin (supabase/migrations/20261103120000_feedback_261102.sql,
// 20261203120000_community_admin_by_email.sql); the guards here only give a friendly message first.

const EMAIL_MAX = 320 // logins.email

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

// The admin named by a login's email (on this site) and a username in the community. `optional`:
// an empty username is fine (the login may already have an account there, which keeps its name).
function checkAdmin(email: string, username: string, optional: boolean): string | null {
  if (!email.includes('@') || email.length > EMAIL_MAX) return t.platform.emailInvalid
  if (!username) return optional ? null : t.platform.usernameNeeded
  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) return t.join.usernameLength
  if (username.includes('@')) return t.join.usernameAt
  return null
}

// What add_community_admin and create_community_with_admin raise about the admin.
function adminError(code: string): string | null {
  if (code === 'P0002') return t.platform.noLogin
  if (code === '23502') return t.platform.usernameNeeded
  if (code === '23514') return t.join.usernameLength
  if (code === '42501') return t.platform.notAllowed
  return null
}

// A new community at /{slug} on the site (domain) the platform admin is on, with its first admin
// in the same transaction: a login of this site, by email, with a username for the community.
export async function createCommunityAction(
  slug: unknown,
  name: unknown,
  headline: unknown,
  adminEmail: unknown,
  adminUsername: unknown,
): Promise<PlatformResult> {
  const [address, title, subtitle, email, username] = [text(slug).toLowerCase(), text(name), text(headline), text(adminEmail).toLowerCase(), text(adminUsername)]
  if (!SLUG.test(address)) return { error: t.platform.badAddress }
  if (!title || title.length > NAME_MAX || subtitle.length > HEADLINE_MAX) return { error: t.platform.invalid }
  const invalid = checkAdmin(email, username, false)
  if (invalid) return { error: invalid }

  const [supabase, site] = await Promise.all([createClient(), requestSite()])
  const { error } = await supabase.rpc('create_community_with_admin', {
    p_site: site,
    p_slug: address,
    p_name: title,
    p_headline: subtitle,
    p_admin_email: email,
    p_admin_username: username,
  })
  if (error) {
    // In a new community the only unique value that can clash is the address.
    if (error.code === '23505') return { error: t.platform.taken }
    if (error.code === '22023') return { error: t.platform.badAddress }
    return { error: adminError(error.code) ?? t.common.error }
  }
  refresh()
}

// Make the login behind an email (on this site) an admin of the community. With no account there
// yet one is made with the username, so a community with no members can get its first admin.
export async function addCommunityAdminAction(communityId: unknown, adminEmail: unknown, adminUsername: unknown): Promise<PlatformResult> {
  const [email, username] = [text(adminEmail).toLowerCase(), text(adminUsername)]
  if (!isUuid(communityId)) return { error: t.platform.invalid }
  const invalid = checkAdmin(email, username, true)
  if (invalid) return { error: invalid }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('add_community_admin', { p_community: communityId, p_email: email, p_username: username })
  if (error) {
    if (error.code === '23505') return { error: t.join.usernameTaken }
    if (error.code === '42501') return { error: t.platform.cannotAppoint }
    return { error: adminError(error.code) ?? t.common.error }
  }
  deletePrivateFiles(data)
  refresh()
}

// Make a member of the community its admin, or a member again. Appointing an applicant approves
// them; their application images go from Storage after the response.
export async function setCommunityAdminAction(communityId: string, username: string, admin: boolean): Promise<PlatformResult> {
  if (!isUuid(communityId) || typeof username !== 'string' || !username.trim() || typeof admin !== 'boolean') return { error: t.platform.invalid }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('set_community_admin', { p_community: communityId, p_username: username.trim(), p_admin: admin })
  if (error) {
    if (error.code === '22023') return { error: t.platform.noMember }
    if (error.code === '42501') return { error: t.platform.notAllowed }
    return { error: t.common.error }
  }
  deletePrivateFiles(data)
  refresh()
}
