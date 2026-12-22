'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Icon } from '@/components/ui/Icon'
import { formatChatTime } from '@/lib/format'
import { t } from '@/lib/i18n'
import { createClient } from '@/lib/supabase/browser'
import { CHAT_LIST_PAGE, toChatListItem } from '../list'
import { isReadHere, onReadHere, readHereVersion } from '../read-here'
import type { ChatListItem } from '../types'

// Start loading the next page this far before the end of the list.
const LOAD_AHEAD = '600px'
// Wait this long after the last key before searching the server.
const SEARCH_DELAY_MS = 250

// A1. The first page is the server's (chat_list_page: unread first, then newest); the next pages load
// on scroll, and a search looks through all chats, not only the loaded ones (client feedback 261212).
// It reloads when the app comes back to the screen and when the list is shown again after another
// page; there is no live channel for the list (docs/backend-design.md §8). The chat that is open
// (desktop) shows no unread number.
export function ChatList({ community, communityId, chats, now }: { community: string; communityId: string; chats: ChatListItem[]; now: number }) {
  useSyncExternalStore(onReadHere, readHereVersion, () => 0) // a chat read in this tab shows as read at once
  const path = usePathname()
  const router = useRouter()
  const shown = useRef(false)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const [more, setMore] = useState<ChatListItem[]>([])
  const [done, setDone] = useState(chats.length < CHAT_LIST_PAGE)
  const [found, setFound] = useState<{ query: string; chats: ChatListItem[] } | null>(null)
  const loading = useRef(false)
  const end = useRef<HTMLDivElement>(null)

  // A refreshed first page keeps the pages already loaded; a chat is never listed twice.
  const all = useMemo(() => {
    const first = new Set(chats.map((chat) => chat.id))
    return [...chats, ...more.filter((chat) => !first.has(chat.id))]
  }, [chats, more])

  const loadMore = useCallback(async () => {
    if (loading.current || done) return
    loading.current = true
    const { data, error } = await createClient().rpc('chat_list_page', { p_community: communityId, p_limit: CHAT_LIST_PAGE, p_offset: all.length })
    loading.current = false
    // A failed page is tried again on the next scroll.
    if (error) return
    setMore((current) => [...current, ...data.map(toChatListItem)])
    if (data.length < CHAT_LIST_PAGE) setDone(true)
  }, [all.length, communityId, done])

  useEffect(() => {
    const node = end.current
    if (!node || done || deferredQuery) return
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && void loadMore(), { rootMargin: LOAD_AHEAD })
    observer.observe(node)
    return () => observer.disconnect()
  }, [deferredQuery, done, loadMore])

  // With chats not loaded yet, the search asks the server (the name, or the other person's username).
  useEffect(() => {
    if (!deferredQuery || done) return
    let stale = false
    const timer = setTimeout(async () => {
      const { data, error } = await createClient().rpc('chat_list_page', { p_community: communityId, p_limit: 100, p_query: deferredQuery })
      if (!stale && !error) setFound({ query: deferredQuery, chats: data.map(toChatListItem) })
    }, SEARCH_DELAY_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [communityId, deferredQuery, done])

  // Pages stay alive between visits (Activity): this runs again each time the list is shown.
  useEffect(() => {
    if (shown.current) router.refresh()
    shown.current = true
    const onVisibility = () => {
      if (document.visibilityState === 'visible') router.refresh()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [router])

  // While the server search runs, the loaded chats that match show at once.
  const visible = !deferredQuery
    ? all
    : !done && found?.query === deferredQuery
      ? found.chats
      : all.filter((chat) => chat.name.toLowerCase().includes(deferredQuery))

  return (
    <>
      <div className="px-4 py-3">
        <label className="flex h-11 items-center gap-2 rounded-xl bg-rail px-3 text-ink focus-within:ring-2 focus-within:ring-accent">
          <Icon name="search" className="size-5" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.chats.search}
            aria-label={t.chats.search}
            className="h-full flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink/50"
          />
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="px-6 py-10 text-center text-muted">
          {deferredQuery ? t.chats.noMatch(query.trim()) : t.chats.empty}
        </p>
      ) : (
        <ul>
          {visible.map((chat) => {
            const current = path === `/${community}/chats/${chat.id}`
            const unread = current || isReadHere(chat.id, chat.lastMessageAt) ? 0 : chat.unread
            return (
              <li key={chat.id} className="[contain-intrinsic-size:auto_68px] [content-visibility:auto]">
                <Link
                  href={`/${community}/chats/${chat.id}`}
                  aria-current={current ? 'page' : undefined}
                  className={`mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 ${current ? 'bg-accent/10' : 'hover:bg-hover'}`}
                >
                  <Avatar name={chat.name} seed={chat.colorSeed} shape={chat.kind === 'group' ? 'square' : 'circle'} src={chat.icon} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-[16px] text-ink ${unread > 0 ? 'font-bold' : 'font-semibold'}`}>{chat.name}</span>
                      <span className={`shrink-0 text-[13px] ${unread > 0 ? 'font-semibold text-accent' : 'text-muted'}`}>
                        {formatChatTime(chat.lastMessageAt, now)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className={`truncate text-[14px] ${unread > 0 ? 'text-ink' : 'text-muted'}`}>{chat.lastMessage ?? t.chats.noMessages}</span>
                      {unread > 0 ? (
                        <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-accent px-1.5 text-[12px] font-bold text-white">
                          {unread}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <div ref={end} aria-hidden />
    </>
  )
}
