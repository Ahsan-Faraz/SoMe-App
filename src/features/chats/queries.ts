import 'server-only'
import { cache } from 'react'
import { getCommunity } from '@/features/communities/queries'
import { getProfileSchema } from '@/features/fields/queries'
import { isUuid } from '@/lib/guards'
import { createClient } from '@/lib/supabase/server'
import { withThumbnails } from './images'
import { CHAT_LIST_PAGE, toChatListItem } from './list'
import { CATCH_UP_LIMIT, MESSAGE_PAGE, toMessage, type MessageRow } from './messages'
import type { ChatHeader, ChatListItem, ChatPage, DirectoryEntry } from './types'

// Chats read through RPCs that check the caller's membership and the community
// (supabase/migrations/20261018120000_chats.sql). Nothing here is cached across requests:
// messages, unread numbers and membership are always live.

// A1, the first page: unread chats first, then newest activity, in one call (chat_list_page; the
// next pages and the search load on the phone). cache(): the chats layout (desktop pane) and the A1
// page share it within a request.
export const listChats = cache(async (slug: string): Promise<{ communityId: string; chats: ChatListItem[] }> => {
  const community = await getCommunity(slug)
  if (!community) return { communityId: '', chats: [] }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('chat_list_page', { p_community: community.id, p_limit: CHAT_LIST_PAGE })
  if (error) throw error
  return { communityId: community.id, chats: data.map(toChatListItem) }
})

// A4 header (and the chat's sub-pages: notes, leave, calendar), or null when the viewer is not in
// this chat here. cache(): a page and its layout parts share it.
export const getChatHeader = cache(async (slug: string, chatId: string): Promise<ChatHeader | null> => {
  const community = await getCommunity(slug)
  if (!community || !isUuid(chatId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('chat_header', { p_community: community.id, p_chat: chatId })
  if (error) throw error
  const row = data[0]
  return row
    ? {
        id: row.chat_id,
        kind: row.kind === 'group' ? 'group' : 'dm',
        name: row.name,
        otherUserId: row.other_user_id,
        lastSeq: Number(row.last_seq),
        lastReadSeq: Number(row.last_read_seq ?? 0),
        blocked: row.blocked,
        manage: row.manage,
        canPost: row.can_post,
        allow: { comment: row.allow_commenting, react: row.allow_reactions, edit: row.allow_post_editing },
        calendar: row.calendar,
        infoHeadline: row.info_headline,
      }
    : null
})

// Read messages shown above the first unread one, so it is clear where the new ones start.
const UNREAD_CONTEXT = 2

// A4: the header and the newest messages, in one round trip (both calls run at once); the page's
// photo thumbnails are then signed in one Storage call (only when it has photos).
export async function getChatPage(slug: string, chatId: string, viewerId: string): Promise<ChatPage | null> {
  const community = await getCommunity(slug)
  if (!community || !isUuid(chatId)) return null
  const supabase = await createClient()
  const [header, messages, schema] = await Promise.all([
    getChatHeader(slug, chatId),
    supabase.rpc('list_messages', { p_community: community.id, p_chat: chatId, p_limit: MESSAGE_PAGE }),
    getProfileSchema(community.id),
  ])
  if (messages.error) throw messages.error
  if (!header) return null
  const statuses = Object.fromEntries(schema.statuses.map((status) => [status.id, status.label]))
  let rows = messages.data as MessageRow[]
  let hasOlder = rows.length === MESSAGE_PAGE
  // Open at the first unread message (client feedback 261218), with a few read ones above it. Up to
  // 100 back: one more call fills the gap to the newest page. Further back: the 100 messages from
  // there instead (seq is in order, so a range of numbers is a range of messages); newer ones load
  // as the reader scrolls down.
  let hasNewer = false
  const unread = header.lastSeq > header.lastReadSeq
  const oldest = rows.at(-1)?.seq
  const from = header.lastReadSeq + 1 - UNREAD_CONTEXT // the oldest message to have on screen
  if (unread && hasOlder && oldest !== undefined && oldest > from) {
    const gap = oldest - from
    const near = rows.length + gap <= CATCH_UP_LIMIT
    const more = await supabase.rpc(
      'list_messages',
      near
        ? { p_community: community.id, p_chat: chatId, p_before: oldest, p_limit: gap }
        : { p_community: community.id, p_chat: chatId, p_after: from - 1, p_before: from + CATCH_UP_LIMIT, p_limit: CATCH_UP_LIMIT },
    )
    if (more.error) throw more.error
    const span = more.data as MessageRow[]
    if (near) {
      hasOlder = span.length === gap
      rows = [...rows, ...span]
    } else {
      hasOlder = from > 1
      hasNewer = true
      rows = span
    }
  }
  const page = rows.map((row) => toMessage(row, viewerId, header.kind === 'group', statuses)).reverse()
  const firstUnread = unread ? (page.find((message) => message.seq !== null && message.seq > header.lastReadSeq && !message.mine)?.seq ?? null) : null
  return {
    ...header,
    messages: await withThumbnails(supabase, page),
    hasOlder,
    hasNewer,
    firstUnread,
  }
}

// Status id → label, for the phone to label live group posts.
export async function getStatusLabels(slug: string): Promise<Record<string, string>> {
  const community = await getCommunity(slug)
  if (!community) return {}
  const schema = await getProfileSchema(community.id)
  return Object.fromEntries(schema.statuses.map((status) => [status.id, status.label]))
}

// B2 "DM": the viewer's DM with this person, or null (the DM page then starts one on the first message).
export async function findDm(slug: string, userId: string): Promise<string | null> {
  const community = await getCommunity(slug)
  if (!community || !isUuid(userId)) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('find_dm', { p_community: community.id, p_user: userId })
  if (error) throw error
  return data
}

// A25: the applicant's DM with the community admin, only once the admin has written in it. Null
// until then: no "Chat with admin" button at all, not even a dimmed one.
export async function getAdminChatId(slug: string): Promise<string | null> {
  const community = await getCommunity(slug)
  if (!community) return null
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_chat', { p_community: community.id })
  if (error) throw error
  return data
}

// A2 "Find new user/group" before anything is typed: the groups set "Visible in group list" that
// the viewer is not in (client feedback 261205), at most 50, in name order. Per viewer, so not cached.
export async function getListedGroups(slug: string, communityId: string): Promise<DirectoryEntry[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('listed_groups', { p_community: communityId })
  if (error) throw error
  return data.map((row) => ({ id: row.id, kind: 'group', name: row.name, detail: row.headline ?? '', icon: null, href: `/${slug}/groups/${row.id}/join` }))
}
