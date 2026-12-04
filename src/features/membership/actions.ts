'use server'

import { refresh } from 'next/cache'
import { headers } from 'next/headers'
import { after } from 'next/server'
import { getCommunity } from '@/features/communities/queries'
import type { UploadedPhoto } from '@/features/profiles/photo'
import { sendEmail } from '@/lib/email'
import { isBool, isRecord, isUuid } from '@/lib/guards'
import { t } from '@/lib/i18n'
import { LONG_TEXT_MAX, REAL_NAME_MAX } from '@/lib/limits'
import { deletePrivateFiles } from '@/lib/supabase/private-files'
import { createClient } from '@/lib/supabase/server'
import { REAL_NAMES, STATE_FIELDS } from './types'

// Community applications and admin records (step 4). Each action is one RPC that checks the caller
// (supabase/migrations/20261016120000_applications.sql); the guards here only give a friendly message
// first. refresh() sends the fresh screen back in the same response. Group scopes are step 7.

export type MembershipResult = { error: string } | undefined

export type ApplicationInput = { photo: UploadedPhoto | null; idPhoto: UploadedPhoto | null; message: string; realNames: string[] }

// A25 (client feedback 261204): save the community application's parts. Before sending they are a
// draft; "Save profile" sends it (saveApplyingProfileAction). After sending they stay editable until
// an admin decides. Only the parts that changed are sent: a key left out keeps its value, a photo
// null removes it. New images are already in the private bucket; replaced ones go from Storage.
export type ApplicationPatch = { message?: string; realNames?: string[]; photo?: UploadedPhoto | null; idPhoto?: UploadedPhoto | null }

export async function saveApplicationAction(slug: string, patch: ApplicationPatch): Promise<MembershipResult> {
  if (!isApplicationPatch(patch)) return { error: t.apply.missing }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('save_application', {
    p_community: community.id,
    p_application: {
      ...(patch.message !== undefined ? { message: patch.message.trim() } : {}),
      ...(patch.realNames ? { real_name_1: patch.realNames[0]?.trim() ?? '', real_name_2: patch.realNames[1]?.trim() ?? '' } : {}),
      ...(patch.photo !== undefined ? { photo: patch.photo ? photoJson(patch.photo) : null } : {}),
      ...(patch.idPhoto !== undefined ? { id_photo: patch.idPhoto ? photoJson(patch.idPhoto) : null } : {}),
    },
  })
  if (error) {
    if (error.code === '23502') return { error: t.apply.missing }
    if (error.code === '23514') return { error: t.apply.tooLong }
    // Decided meanwhile (approved, or no open application): the fresh screen shows where they are.
    if (error.code === '42501' || error.code === 'P0002') {
      refresh()
      return { error: t.apply.decided }
    }
    return { error: t.common.error }
  }
  deletePrivateFiles(data)
  refresh()
}

// A24: apply to a group, once while open. The image is already in the private bucket.
export async function applyToGroupAction(slug: string, groupId: string, input: ApplicationInput): Promise<MembershipResult> {
  if (!isUuid(groupId) || !isApplicationInput(input)) return { error: t.apply.missing }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const supabase = await createClient()
  const { error } = await supabase.rpc('apply_to_group', {
    p_community: community.id,
    p_chat: groupId,
    p_application: {
      ...(input.photo ? { photo: photoJson(input.photo) } : {}),
      message: input.message.trim(),
      real_name_1: input.realNames[0]?.trim() ?? '',
      real_name_2: input.realNames[1]?.trim() ?? '',
    },
  })
  if (error) {
    if (error.code === '23505') return { error: t.apply.applied }
    if (error.code === '23502') return { error: t.apply.missing }
    return { error: t.common.error }
  }
  refresh()
}

// A20/A21 and A22/A23: Approve (Q5: the only button for now; the database also takes 'later' and
// 'rejected'). The community's or a group's application: the database checks the right admin. The
// approval email (community only) goes out after the response; a failed email never undoes it.
export async function approveApplicationAction(slug: string, applicationId: string): Promise<MembershipResult> {
  if (!isUuid(applicationId)) return { error: t.common.error }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('decide_application', { p_application: applicationId, p_decision: 'approved' })
  if (error) return { error: error.code === '42501' ? t.builder.notAllowed : t.membership.decided }

  deletePrivateFiles(data)
  const email = isRecord(data) && typeof data.email === 'string' ? data.email : null
  const username = isRecord(data) && typeof data.username === 'string' ? data.username : ''
  if (email) {
    const origin = (await headers()).get('origin') ?? ''
    after(async () => {
      await sendEmail({
        to: email,
        fromName: community.name,
        site: community.site,
        subject: t.email.approvedSubject(community.name),
        text: t.email.approvedBody(username, community.name, `${origin}/${slug}/login`),
      })
    })
  }
  refresh()
}

export type RecordPatch = { realNames?: string[]; state?: string[]; notes?: string }

// A21/A31 (groupId null) or A22/A30: the community's or a group's record of a member, saved when a
// field is left.
export async function saveRecordAction(slug: string, groupId: string | null, userId: string, patch: RecordPatch): Promise<MembershipResult> {
  if (!isUuid(userId) || (groupId !== null && !isUuid(groupId)) || !isRecordPatch(patch)) return { error: t.membership.invalid }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const record: Record<string, string> = {}
  patch.realNames?.forEach((name, index) => (record[`real_name_${index + 1}`] = name.trim()))
  patch.state?.forEach((value, index) => (record[`state_${index + 1}`] = value.trim()))
  if (patch.notes !== undefined) record.notes = patch.notes.trim()

  const supabase = await createClient()
  const { error } = groupId
    ? await supabase.rpc('save_group_record', { p_community: community.id, p_chat: groupId, p_user: userId, p_record: record })
    : await supabase.rpc('save_admin_record', { p_community: community.id, p_user: userId, p_record: record })
  if (error) return { error: error.code === '42501' ? t.builder.notAllowed : t.membership.invalid }
  refresh()
}

// A31: remove a member from the community (they lose access; their data stays).
export async function removeMemberAction(slug: string, userId: string): Promise<MembershipResult> {
  if (!isUuid(userId)) return { error: t.common.error }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('remove_member', { p_community: community.id, p_user: userId })
  if (error) return { error: error.code === '42501' ? t.builder.notAllowed : t.common.error }
  deletePrivateFiles(data)
  refresh()
}

const photoJson = (photo: UploadedPhoto) => ({ path: photo.path, thumb_path: photo.thumbPath, width: photo.width, height: photo.height, taken_in_app: photo.takenInApp })

const isUploadedPhoto = (value: unknown): value is UploadedPhoto =>
  isRecord(value) &&
  typeof value.path === 'string' &&
  typeof value.thumbPath === 'string' &&
  Number.isInteger(value.width) &&
  Number.isInteger(value.height) &&
  isBool(value.takenInApp)

const WHOLE = /^-?\d{0,9}$/
const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim().length <= max

function isApplicationPatch(value: unknown): value is ApplicationPatch {
  return (
    isRecord(value) &&
    (value.message === undefined || isText(value.message, LONG_TEXT_MAX)) &&
    (value.realNames === undefined ||
      (Array.isArray(value.realNames) && value.realNames.length <= REAL_NAMES && value.realNames.every((name) => isText(name, REAL_NAME_MAX)))) &&
    (value.photo === undefined || value.photo === null || isUploadedPhoto(value.photo)) &&
    (value.idPhoto === undefined || value.idPhoto === null || isUploadedPhoto(value.idPhoto))
  )
}

function isApplicationInput(value: unknown): value is ApplicationInput {
  return (
    isRecord(value) &&
    (value.photo === null || isUploadedPhoto(value.photo)) &&
    (value.idPhoto === null || isUploadedPhoto(value.idPhoto)) &&
    isText(value.message, LONG_TEXT_MAX) &&
    Array.isArray(value.realNames) &&
    value.realNames.length <= REAL_NAMES &&
    value.realNames.every((name) => isText(name, REAL_NAME_MAX))
  )
}

function isRecordPatch(value: unknown): value is RecordPatch {
  return (
    isRecord(value) &&
    (value.realNames === undefined || (Array.isArray(value.realNames) && value.realNames.length <= REAL_NAMES && value.realNames.every((name) => isText(name, REAL_NAME_MAX)))) &&
    (value.state === undefined ||
      (Array.isArray(value.state) && value.state.length <= STATE_FIELDS && value.state.every((item) => typeof item === 'string' && WHOLE.test(item.trim())))) &&
    (value.notes === undefined || isText(value.notes, LONG_TEXT_MAX))
  )
}
