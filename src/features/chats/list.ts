import { profilePhotoUrl } from '@/features/profiles/photo'
import type { Database } from '@/lib/supabase/database.types'
import type { ChatListItem } from './types'

// A1 rows (chat_list_page), turned into list items the same way on the server (first page) and on
// the phone (the next pages and the search).

// One page: the first on the server, the next ones on scroll (client feedback 261212: a list cut at
// 50 hid read groups for admins with many unread chats).
export const CHAT_LIST_PAGE = 50

type ChatListRow = Database['public']['Functions']['chat_list_page']['Returns'][number]

export function toChatListItem(row: ChatListRow): ChatListItem {
  return {
    id: row.chat_id,
    kind: row.kind === 'group' ? 'group' : 'dm',
    name: row.name,
    icon: row.other_icon ? profilePhotoUrl(row.other_icon) : null,
    colorSeed: row.kind !== 'group' && row.other_user_id ? row.other_user_id : row.chat_id,
    lastMessage: row.preview,
    lastMessageAt: row.last_message_at,
    unread: Number(row.unread),
  }
}
