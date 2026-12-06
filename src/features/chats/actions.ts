'use server'

import { headers } from 'next/headers'
import { redirect, RedirectType } from 'next/navigation'
import { after } from 'next/server'
import { getCommunity } from '@/features/communities/queries'
import { sendEmail } from '@/lib/email'
import { isRecord, isUuid } from '@/lib/guards'
import { t } from '@/lib/i18n'
import { createClient } from '@/lib/supabase/server'
import { deletePrivateFiles } from '@/lib/supabase/private-files'

export type LeaveMode = 'keep' | 'delete' | 'leave'
export type ChatResult = { error: string } | undefined

// G1/A4 "Leave" (D12): a DM is kept read-only ("keep") or deleted for both ("delete"), and the other
// person is blocked either way; a group is left ("leave"). One RPC that checks the caller
// (supabase/migrations/20261020120000_blocks.sql). Then the chat (kept) or the chat list.
export async function leaveChatAction(slug: string, chatId: string, mode: LeaveMode): Promise<ChatResult> {
  if (!isUuid(chatId) || !['keep', 'delete', 'leave'].includes(mode)) return { error: t.common.error }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('leave_chat', { p_community: community.id, p_chat: chatId, p_mode: mode })
  if (error) return { error: error.code === '42501' ? t.leave.notAllowed : t.common.error }
  deletePrivateFiles(data)
  redirect(mode === 'keep' ? `/${slug}/chats/${chatId}` : `/${slug}/chats`, RedirectType.replace)
}

// B3/B5 "Delete": a post (and its comments). The database checks who may; their images go from
// Storage after the response. The chat screen removes the post itself (and gets the broadcast).
export async function deleteMessageAction(slug: string, chatId: string, seq: number): Promise<ChatResult> {
  if (!isUuid(chatId) || !Number.isSafeInteger(seq) || seq < 1) return { error: t.common.error }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('delete_message', { p_community: community.id, p_chat: chatId, p_seq: seq })
  if (error) return { error: error.code === '42501' ? t.chats.notAllowed : t.common.error }
  deletePrivateFiles(data)
}

// An admin just wrote in a DM: when the other person is still applying, they get an email, at most
// one per 3 hours (client feedback 261204). The database decides and records it (applicant_notice);
// the email goes out after the response, and a failed email changes nothing. done: the thread need
// not ask again while it is open.
export async function notifyApplicantAction(slug: string, chatId: string): Promise<{ done: boolean }> {
  if (!isUuid(chatId)) return { done: true }
  const community = await getCommunity(slug)
  if (!community) return { done: true }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('applicant_notice', { p_community: community.id, p_chat: chatId })
  if (error) return { done: false }
  const email = isRecord(data) && typeof data.email === 'string' ? data.email : null
  if (email) {
    const username = isRecord(data) && typeof data.username === 'string' ? data.username : ''
    const origin = (await headers()).get('origin') ?? ''
    after(() =>
      sendEmail({
        to: email,
        fromName: community.name,
        site: community.site,
        subject: t.email.adminWroteSubject(community.name),
        text: t.email.adminWroteBody(username, community.name, `${origin}/${slug}/login`),
      }),
    )
  }
  return { done: true }
}
