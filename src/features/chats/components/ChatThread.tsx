'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { Avatar } from '@/components/ui/Avatar'
import { Icon } from '@/components/ui/Icon'
import { scrollArea } from '@/components/ui/Screen'
import type { PickedPhoto } from '@/features/albums/types'
import type { UploadedPhoto } from '@/features/profiles/photo'
import { useDraft } from '@/lib/drafts'
import { formatPostTime } from '@/lib/format'
import { withBack } from '@/lib/back'
import { t } from '@/lib/i18n'
import { IMAGE_THUMB_PX, MESSAGE_MAX } from '@/lib/limits'
import { photoLabel, photoLabelClass } from '@/lib/photo-label'
import { createClient } from '@/lib/supabase/browser'
import { deleteMessageAction, notifyApplicantAction } from '../actions'
import { signPaths, withThumbnails } from '../images'
import { CATCH_UP_LIMIT, isMessageRow, MESSAGE_PAGE, mergeMessages, newestSeq, pickReaction, toMessage, toReactions, type MessageRow } from '../messages'
import type { ChatMessage, ChatRules } from '../types'
import { readHere } from '../read-here'
import { useScrollRest } from '../useScrollRest'
import { useStickToBottom } from '../useStickToBottom'
import { MessageText } from './MessageText'
import type { ReactionDetail } from './PostSheet'

const PostSheet = dynamic(() => import('./PostSheet').then((mod) => mod.PostSheet), { ssr: false })
const PictureSheet = dynamic(() => import('./PictureSheet').then((mod) => mod.PictureSheet), { ssr: false })
const ImageViewer = dynamic(() => import('./ImageViewer').then((mod) => mod.ImageViewer), { ssr: false })

const LONG_PRESS_MS = 450
// An open chat saves what is read at most this often while posts come in (one small update).
const MARK_READ_MS = 1500
// Older messages start loading this close to the top (about two phone screens), so scrolling up
// rarely reaches the top before they are there.
const OLDER_AT_PX = 1500
// Further ahead once you are reading back: they are only added when the scrolling stops (useScrollRest).
const OLDER_READING_PX = 5000
// New messages keep the view at the bottom only when you are already there (else you are reading back).
const NEAR_BOTTOM_PX = 150
// A picture in the chat is at most this tall; it keeps its own shape (no cropping).
const IMAGE_MAX_HEIGHT_PX = 320

// A picture's place on screen, kept free before the picture itself is there: the size its thumbnail
// will have (resizeImage), from the size saved with the photo. Without it a picture had no height until
// it loaded and then pushed the posts below it down, so long chats jumped (client feedback 261219).
// undefined: no saved size (a picture still being sent); it then shows at its own size.
function pictureSize(photo: ChatMessage['photo']): { width: number; aspectRatio: string } | undefined {
  if (!photo?.width || !photo.height) return undefined
  const scale = Math.min(1, IMAGE_THUMB_PX / Math.max(photo.width, photo.height))
  return { width: Math.max(1, Math.round(photo.width * scale)), aspectRatio: `${photo.width} / ${photo.height}` }
}
// An empty new DM looks this often for the DM the other person may have made (one indexed lookup).
const NEW_DM_CHECK_MS = 3000

// Space above the first unread message when a chat opens there.
const UNREAD_GAP_PX = 12

// After the next render: stick to the bottom, keep this distance from the bottom (an older page was
// added above), show this message at the top when it is above the screen (the first unread one,
// client feedback 261218), or leave the scroll where it is.
type Anchor = 'bottom' | number | { seq: number } | null

// A picture you are sending: the image to upload, and the upload once done (a retry reuses it).
type Outgoing = { blob: Blob; verified: boolean; uploaded: UploadedPhoto | null }

// A4. Messages on screen: the newest page from the server, older pages added on scroll up, and live
// changes from the chat's private Realtime channel (new posts, reactions, edits, deletions). Sending
// shows the post at once and saves it straight to the database (send_message), with a comment's
// post and a picture when there is one; the database numbers it and broadcasts it. Reactions and
// edits are saved the same way and shown at once; deleting goes through the server (it also deletes
// the pictures' files). Pictures are private: thumbnails are signed for the viewer, the full image
// when tapped. Opening and leaving the chat mark it read; a reconnect or coming back to the app loads
// anything missed (one call). A new DM (chatId null) is made on the first message. A DM with a block
// is read only for both; when the other person blocks or deletes the chat while it is open, the
// channel says so at once. Keyed by chat: each chat has its own state.
export function ChatThread({
  community,
  communityId,
  chatId,
  dmUserId = null,
  group,
  initial,
  hasOlder,
  firstUnread = null,
  hasNewer = false,
  lastSeq = 0,
  blocked: blockedOnServer = false,
  statuses,
  viewerId,
  viewerIcon = null,
  isAdmin,
  notifyApplicant = false,
  rules,
  backHref,
  openedFrom,
}: {
  community: string
  communityId: string
  chatId: string | null // null: a DM that doesn't exist yet
  dmUserId?: string | null // the new DM's other person
  group: boolean
  initial: ChatMessage[] // oldest first
  hasOlder: boolean
  firstUnread?: number | null // open here instead of at the newest message
  hasNewer?: boolean // the page stops before the newest message: the rest loads on scroll down
  lastSeq?: number // the chat's newest number when the page was read (deleted posts included)
  blocked?: boolean // a DM where one of the two blocked the other
  statuses: Record<string, string> // Status id → label, for live group posts
  viewerId: string
  viewerIcon?: string | null // the viewer's profile image, for posts while they are being sent
  isAdmin: boolean // runs this group: may delete any post
  notifyApplicant?: boolean // a community admin in a DM: the other person may be an applicant to email
  rules: ChatRules
  backHref: string
  openedFrom?: string // a new DM opened from a profile: the saved DM's Back still returns there
}) {
  const router = useRouter()
  const chatHref = useCallback(
    (id: string) => (openedFrom ? withBack(`/${community}/chats/${id}`, openedFrom) : `/${community}/chats/${id}`),
    [community, openedFrom],
  )
  const [items, setItems] = useState(initial)
  const [older, setOlder] = useState(hasOlder)
  // Many unread: the page starts at the first unread message and newer ones load on scroll down.
  // Until the newest is on screen, live posts are not added (they come in order with the rest), the
  // view does not stick to the bottom, and reading marks only what was shown.
  const [newer, setNewer] = useState(hasNewer)
  const newerNow = useRef(hasNewer)
  const showNewer = (more: boolean) => {
    newerNow.current = more
    setNewer(more)
  }
  const [draft, setDraft] = useState('')
  const [selected, setSelected] = useState<ChatMessage | null>(null)
  const [replying, setReplying] = useState<ChatMessage | null>(null)
  const [editing, setEditing] = useState<ChatMessage | null>(null)
  // The unsent message survives leaving the app (client feedback 261212); not while an old post is
  // being edited (its text is in the box then).
  useDraft(`${viewerId}:chat:${chatId ?? `dm-${dmUserId}`}`, draft, {
    empty: !draft.trim(),
    paused: editing !== null,
    restore: (kept) => setDraft((current) => current || kept),
  })
  const [picture, setPicture] = useState(false)
  const [viewing, setViewing] = useState<{ src: string; verified: boolean; date: string | null } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // Blocked or unblocked while open (the other person left with "Keep chat", or unblocked you);
  // the server's value covers the rest. An unblock also reloads the header for the writing rules.
  const [blockedHere, setBlockedHere] = useState<boolean | null>(null)
  const blocked = blockedHere ?? blockedOnServer
  const scroller = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const stick = useStickToBottom(scroller, list, NEAR_BOTTOM_PX, () => !newerNow.current, firstUnread === null)
  const atRest = useScrollRest(scroller)
  const input = useRef<HTMLTextAreaElement>(null)
  const latest = useRef(items) // the messages on screen, for callbacks that outlive a render
  const anchor = useRef<Anchor>(firstUnread === null ? 'bottom' : { seq: firstUnread })
  const loadingOlder = useRef(false)
  const loadingNewer = useRef(false)
  const readUpTo = useRef(0)
  // Numbers of posts that were deleted (the newest may be one): read with the chat, else a deleted
  // last post left the chat unread for good (client feedback 261218).
  const gone = useRef(lastSeq)
  // The newest number known (the page's, or a live post's): newer messages load up to it.
  const lastKnown = useRef(lastSeq)
  // Newer messages load after this number (the newest on screen, or past a stretch of deleted ones).
  const forward = useRef(newestSeq(initial))
  useEffect(() => {
    gone.current = Math.max(gone.current, lastSeq)
    lastKnown.current = Math.max(lastKnown.current, lastSeq)
  }, [lastSeq])
  const outgoing = useRef(new Map<string, Outgoing>()) // clientId → a picture being sent
  // Asked once per open chat, after the admin's first post: the server emails an applicant (at most
  // once per 3 hours) and says when there is no need to ask again.
  const askNotify = useRef(notifyApplicant)
  const profileHref = (userId: string) => `/${community}/profiles/${userId}?back=${encodeURIComponent(backHref)}`

  useLayoutEffect(() => {
    latest.current = items
    const element = scroller.current
    const mode = anchor.current
    anchor.current = null
    if (!element || mode === null) return
    if (mode === 'bottom') {
      stick(true)
      element.scrollTop = element.scrollHeight
      // Pictures and link previews may still change the height: settle once they are drawn.
      const frame = requestAnimationFrame(() => (element.scrollTop = element.scrollHeight))
      return () => cancelAnimationFrame(frame)
    }
    if (typeof mode === 'object') {
      element.scrollTop = element.scrollHeight
      const first = list.current?.querySelector<HTMLElement>(`[data-seq="${mode.seq}"]`)
      if (!first) return
      const top = first.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop
      // Everything new already fits on the screen: stay at the newest message.
      const above = top < element.scrollTop
      if (above) element.scrollTop = top - UNREAD_GAP_PX
      stick(!above)
      return
    }
    element.scrollTop = element.scrollHeight - mode
  }, [items, stick])

  const nearBottom = () => {
    const element = scroller.current
    return !element || element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PX
  }

  const update = (seq: number, change: (message: ChatMessage) => ChatMessage) =>
    setItems((current) => current.map((message) => (message.seq === seq ? change(message) : message)))

  // Rows from the database or the channel, with their thumbnails signed (one call), added in order.
  const toMessages = useCallback(
    (rows: MessageRow[]) => withThumbnails(createClient(), rows.map((row) => toMessage(row, viewerId, group, statuses))),
    [viewerId, group, statuses],
  )

  // Shown again after a while away (pages stay alive): what came in meanwhile opens at its first post.
  const returning = useRef(false)

  // back: what came in while the chat was away (a catch-up after it showed again).
  const receive = useCallback(
    async (rows: MessageRow[], back = false) => {
      if (rows.length === 0) return
      if (newerNow.current) {
        // Not on screen yet: it loads in order on scroll down.
        lastKnown.current = Math.max(lastKnown.current, ...rows.map((row) => row.seq))
        return
      }
      const incoming = await toMessages(rows)
      // The oldest of them by someone else (the rows come newest first).
      const first = back ? (incoming.findLast((message) => message.seq !== null && !message.mine)?.seq ?? null) : null
      if (nearBottom()) anchor.current = first === null ? 'bottom' : { seq: first }
      setItems((current) => mergeMessages(current, incoming))
    },
    [toMessages],
  )

  // Everything newer than the newest message on screen, in one call. More than a page missed: show
  // the newest page instead (older ones load on scroll up), so nothing is skipped silently.
  const catchUp = useCallback(async () => {
    if (!chatId) return
    const back = returning.current
    returning.current = false
    if (newerNow.current) return // the newer messages load on scroll down
    const { data, error } = await createClient().rpc('list_messages', {
      p_community: communityId,
      p_chat: chatId,
      p_after: newestSeq(latest.current),
      p_limit: CATCH_UP_LIMIT,
    })
    if (error || !data) return
    const rows = data as unknown as MessageRow[]
    if (rows.length < CATCH_UP_LIMIT) return receive(rows, back)
    const page = await toMessages(rows.slice(0, MESSAGE_PAGE))
    anchor.current = 'bottom'
    setItems((current) => mergeMessages(current.filter((message) => message.seq === null), page))
    setOlder(true)
  }, [chatId, communityId, receive, toMessages])

  // Read up to the newest message on screen; only when that moved on.
  const markRead = useCallback(async () => {
    const shown = newestSeq(latest.current)
    const seq = newerNow.current ? shown : Math.max(shown, gone.current)
    if (!chatId) return
    const newest = newerNow.current ? undefined : latest.current.findLast((message) => message.seq !== null)
    if (newest) readHere(chatId, newest.createdAt)
    if (seq <= readUpTo.current) return
    readUpTo.current = seq
    await createClient().rpc('mark_read', { p_community: communityId, p_chat: chatId, p_seq: seq })
  }, [chatId, communityId])

  // Called from the channel and page events below: always the latest render's version, so the
  // channel itself only depends on the chat (a refresh never makes it leave and join again).
  const onMessage = useEffectEvent((payload: unknown) => {
    if (isMessageRow(payload)) void receive([payload])
  })
  const onReaction = useEffectEvent((payload: unknown) => {
    const { seq, reactions, user_id: userId, emoji } = (payload ?? {}) as { seq?: number; reactions?: Record<string, number>; user_id?: string; emoji?: string | null }
    if (typeof seq !== 'number' || !reactions) return
    // Whose reaction moved decides the "mine" mark: yours (another of your tabs), or keep yours.
    update(seq, (message) => {
      const mine = userId === viewerId ? (emoji ?? null) : (message.reactions.find((reaction) => reaction.mine)?.emoji ?? null)
      return { ...message, reactions: toReactions(reactions, mine) }
    })
  })
  const onEdited = useEffectEvent((payload: unknown) => {
    const { seq, body } = (payload ?? {}) as { seq?: number; body?: string | null }
    if (typeof seq === 'number') update(seq, (message) => ({ ...message, body: body ?? '', edited: true }))
  })
  const onRemoved = useEffectEvent((payload: unknown) => {
    const seqs = (payload ?? {}) as { seqs?: unknown }
    if (!Array.isArray(seqs.seqs)) return
    const removed = seqs.seqs.filter((seq): seq is number => typeof seq === 'number')
    gone.current = Math.max(gone.current, ...removed)
    setItems((current) => current.filter((message) => message.seq === null || !removed.includes(message.seq)))
  })
  const onCatchUp = useEffectEvent(() => void catchUp())
  const onDeleted = useEffectEvent(() => router.replace(`/${community}/chats`))
  const onUnblocked = useEffectEvent(() => {
    setBlockedHere(null)
    router.refresh()
  })

  // The open chat: join its live channel (the database lets members only), mark it read, and catch
  // up whenever the channel (re)joins, the app comes back, or the phone is back online. Leaving
  // (another page, or the app hidden) marks it read again; on leaving, the chat list reloads after.
  useEffect(() => {
    if (!chatId) return
    const supabase = createClient()
    let channel: RealtimeChannel | null = null
    let active = true
    // The first catch-up after this showing: none on the first showing (the server page is new).
    returning.current = readUpTo.current > 0
    void markRead()
    void (async () => {
      await supabase.realtime.setAuth()
      if (!active) return
      channel = supabase
        .channel(`chat:${chatId}`, { config: { private: true } })
        .on('broadcast', { event: 'message' }, ({ payload }) => onMessage(payload))
        .on('broadcast', { event: 'reaction' }, ({ payload }) => onReaction(payload))
        .on('broadcast', { event: 'edited' }, ({ payload }) => onEdited(payload))
        .on('broadcast', { event: 'removed' }, ({ payload }) => onRemoved(payload))
        .on('broadcast', { event: 'blocked' }, () => setBlockedHere(true))
        .on('broadcast', { event: 'unblocked' }, () => onUnblocked())
        .on('broadcast', { event: 'deleted' }, () => onDeleted())
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') onCatchUp()
        })
    })()
    const onVisibility = () => (document.visibilityState === 'visible' ? onCatchUp() : void markRead())
    const onOnline = () => onCatchUp()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
      if (channel) void supabase.removeChannel(channel)
      void markRead().then(() => router.refresh())
    }
  }, [chatId, markRead, router])

  // Posts that come in while you are in the chat are read (client feedback 261220: the list still
  // showed them as new when you came back). Not while the app is in the background.
  const readTimer = useRef<number | null>(null)
  useEffect(() => {
    if (!chatId || readTimer.current !== null) return
    readTimer.current = window.setTimeout(() => {
      readTimer.current = null
      if (document.visibilityState === 'visible') void markRead()
    }, MARK_READ_MS)
  }, [chatId, items, markRead])
  useEffect(
    () => () => {
      if (readTimer.current !== null) window.clearTimeout(readTimer.current)
      readTimer.current = null
    },
    [],
  )

  // A new DM has no channel yet: the other person's first message makes the DM. Look for it while the
  // screen shows (every few seconds, and at once when the app comes back), then open it. Not once a
  // post is on screen here: sending opens the DM itself.
  useEffect(() => {
    if (chatId || !dmUserId) return
    const supabase = createClient()
    let done = false
    const look = async () => {
      if (done || document.visibilityState !== 'visible' || latest.current.length > 0) return
      const { data } = await supabase.rpc('find_dm', { p_community: communityId, p_user: dmUserId })
      if (!data || done || latest.current.length > 0) return
      done = true
      router.replace(chatHref(data))
    }
    const onBack = () => void look()
    const timer = setInterval(onBack, NEW_DM_CHECK_MS)
    document.addEventListener('visibilitychange', onBack)
    window.addEventListener('online', onBack)
    return () => {
      done = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onBack)
      window.removeEventListener('online', onBack)
    }
  }, [chatId, dmUserId, communityId, chatHref, router])

  // The page before the oldest message on screen, kept in place: the view stays where it was.
  const loadOlder = useCallback(async () => {
    const oldest = latest.current.find((message) => message.seq !== null)?.seq
    if (!chatId || !older || loadingOlder.current || !oldest) return
    loadingOlder.current = true
    const { data, error } = await createClient().rpc('list_messages', { p_community: communityId, p_chat: chatId, p_before: oldest, p_limit: MESSAGE_PAGE })
    if (error || !data) {
      loadingOlder.current = false
      return
    }
    const rows = data as unknown as MessageRow[]
    const page = await toMessages(rows)
    await atRest()
    loadingOlder.current = false
    // The list started over meanwhile (a long catch-up): this page no longer joins it.
    if (latest.current.find((message) => message.seq !== null)?.seq !== oldest) return
    const element = scroller.current
    anchor.current = element ? element.scrollHeight - element.scrollTop : null
    // A new list also when nothing older came: the place is put back once the "loading" line above is
    // gone, and not kept for a later message (261219).
    setItems((current) => (page.length === 0 ? [...current] : mergeMessages(current, page)))
    setOlder(rows.length === MESSAGE_PAGE)
  }, [chatId, communityId, older, toMessages, atRest])

  // The next stretch of newer messages, added below (the view stays where it is). Numbers are in
  // order, so one range of 100 numbers is the next 100 messages (fewer where some were deleted).
  const loadNewer = useCallback(async () => {
    if (!chatId || !newerNow.current || loadingNewer.current) return
    loadingNewer.current = true
    let rows: MessageRow[] = []
    // A stretch with every post deleted comes back empty: go on to the next one.
    while (rows.length === 0 && forward.current < lastKnown.current) {
      const from = forward.current
      const { data, error } = await createClient().rpc('list_messages', {
        p_community: communityId,
        p_chat: chatId,
        p_after: from,
        p_before: from + CATCH_UP_LIMIT + 1,
        p_limit: CATCH_UP_LIMIT,
      })
      if (error || !data) {
        loadingNewer.current = false
        return
      }
      rows = data as unknown as MessageRow[]
      forward.current = Math.min(from + CATCH_UP_LIMIT, lastKnown.current)
    }
    const page = await toMessages(rows)
    loadingNewer.current = false
    setItems((current) => mergeMessages(current, page))
    const more = forward.current < lastKnown.current
    showNewer(more)
    // Now at the newest: anything posted meanwhile, and the read mark up to the end.
    if (!more) void catchUp()
  }, [chatId, communityId, toMessages, catchUp])

  // Sending while newer messages are still to load: jump to the newest page first.
  const loadNewest = useCallback(async () => {
    if (!chatId) return
    const { data, error } = await createClient().rpc('list_messages', { p_community: communityId, p_chat: chatId, p_limit: MESSAGE_PAGE })
    if (error || !data) return
    const rows = data as unknown as MessageRow[]
    const page = await toMessages(rows)
    showNewer(false)
    forward.current = Math.max(forward.current, newestSeq(page))
    anchor.current = 'bottom'
    setItems((current) => mergeMessages(current.filter((message) => message.seq === null), page))
    setOlder(rows.length === MESSAGE_PAGE)
  }, [chatId, communityId, toMessages])

  // A first page shorter than the screen can't be scrolled: load older (or newer) ones until it can.
  useEffect(() => {
    const element = scroller.current
    if (!element || element.scrollHeight > element.clientHeight + OLDER_AT_PX) return
    if (older) void loadOlder()
    else if (newer) void loadNewer()
  }, [items, older, newer, loadOlder, loadNewer])

  // Save one post (again, after a failure: the same clientId, so it is saved once; a picture already
  // uploaded is not uploaded again). A new DM is made first, then the page moves to it.
  async function deliver(message: ChatMessage) {
    setItems((current) => current.map((item) => (item.id === message.id ? { ...item, state: 'sending' } : item)))
    const supabase = createClient()
    const failed = () => setItems((current) => current.map((item) => (item.id === message.id ? { ...item, state: 'failed' } : item)))

    let photo: UploadedPhoto | null = null
    const picked = message.clientId ? outgoing.current.get(message.clientId) : undefined
    if (picked) {
      try {
        if (!picked.uploaded) {
          const { uploadPhoto } = await import('@/features/profiles/upload')
          picked.uploaded = await uploadPhoto('private', communityId, viewerId, picked.blob, picked.verified)
        }
        photo = picked.uploaded
      } catch {
        return failed()
      }
    }

    let target = chatId
    if (!target && dmUserId) {
      const { data, error } = await supabase.rpc('open_dm', { p_community: communityId, p_user: dmUserId })
      target = error ? null : data
    }
    const result = target
      ? await supabase.rpc('send_message', {
          p_community: communityId,
          p_chat: target,
          p_body: message.body,
          p_client_id: message.clientId ?? undefined,
          p_reply_to: message.replyTo?.seq ?? undefined,
          p_photo: photo ? { path: photo.path, thumb_path: photo.thumbPath, width: photo.width, height: photo.height, taken_in_app: photo.takenInApp } : undefined,
        })
      : null
    const saved = result && !result.error ? savedOf(result.data) : null
    if (!target || !saved) return failed()
    if (message.clientId) outgoing.current.delete(message.clientId)
    setItems((current) => mergeMessages(current, [{ ...message, id: String(saved.seq), seq: saved.seq, createdAt: saved.createdAt, state: 'sent' }]))
    if (askNotify.current) {
      askNotify.current = false
      const ask = () => (askNotify.current = true)
      notifyApplicantAction(community, target).then((answer) => (answer.done ? undefined : ask()), ask)
    }
    if (!chatId) router.replace(chatHref(target))
  }

  // A new post on screen (sending), then saved.
  function post(body: string, image: { src: string; verified: boolean; date: string } | null, blob: Blob | null) {
    const clientId = crypto.randomUUID()
    if (blob && image) outgoing.current.set(clientId, { blob, verified: image.verified, uploaded: null })
    const message: ChatMessage = {
      id: `c:${clientId}`,
      seq: null,
      clientId,
      author: t.chats.you,
      authorId: viewerId,
      authorIcon: viewerIcon,
      authorStatus: null,
      mine: true,
      system: false,
      body,
      createdAt: new Date().toISOString(),
      state: 'sending',
      reactions: [],
      edited: false,
      replyTo: replying?.seq
        ? { seq: replying.seq, author: replying.author, body: replying.body || t.chats.picture, photo: replying.photo ? { thumbPath: replying.photo.thumbPath, src: replying.imageSrc } : null }
        : null,
      image: image !== null,
      photo: null,
      imageSrc: image?.src ?? null,
      verified: image?.verified ?? false,
      photoDate: image?.date ?? null,
    }
    anchor.current = 'bottom'
    setItems((current) => [...current, message])
    if (newerNow.current) void loadNewest()
    setReplying(null)
    setNotice(null)
    void deliver(message)
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (editing) return void saveEdit(editing, body)
    if (!body) return
    if (body.length > MESSAGE_MAX) {
      setNotice(t.chats.tooLong(MESSAGE_MAX))
      return
    }
    setDraft('')
    post(body, null, null)
  }

  async function sendPicture(shot: PickedPhoto) {
    setPicture(false)
    try {
      // A capture or upload (its file), or an album / profile photo (its address): copied into the chat.
      const blob = shot.blob ?? (await (await fetch(shot.src)).blob())
      post('', shot, blob)
    } catch {
      setNotice(t.chats.pictureFailed)
    }
  }

  // Your one reaction, shown at once and saved; the counts then come from the database.
  function react(message: ChatMessage, emoji: string | null) {
    if (!chatId || message.seq === null) return
    const seq = message.seq
    const before = message.reactions
    update(seq, (item) => ({ ...item, reactions: pickReaction(item.reactions, emoji) }))
    void createClient()
      .rpc('set_reaction', { p_community: communityId, p_chat: chatId, p_seq: seq, p_emoji: emoji as string }) // null takes it back (the generated types can't say so)
      .then(({ data, error }) => {
        if (error) {
          update(seq, (item) => ({ ...item, reactions: before }))
          setNotice(t.chats.notAllowed)
        } else if (data && typeof data === 'object') {
          update(seq, (item) => ({ ...item, reactions: toReactions(data as Record<string, number>, emoji) }))
        }
      })
  }

  function startComment(message: ChatMessage) {
    setEditing(null)
    setReplying(message)
    input.current?.focus()
  }

  function startEdit(message: ChatMessage) {
    setReplying(null)
    setEditing(message)
    setDraft(message.body)
    input.current?.focus()
    // The cursor after the old text (phones put it at the start).
    requestAnimationFrame(() => input.current?.setSelectionRange(message.body.length, message.body.length))
  }

  function stopEdit() {
    setEditing(null)
    setDraft('')
  }

  // The new text at once; back to the old one if the database refuses it.
  async function saveEdit(message: ChatMessage, body: string) {
    if (!chatId || message.seq === null) return
    if (!body && !message.image) return
    const seq = message.seq
    stopEdit()
    update(seq, (item) => ({ ...item, body, edited: true }))
    const { error } = await createClient().rpc('edit_message', { p_community: communityId, p_chat: chatId, p_seq: seq, p_body: body })
    if (error) {
      update(seq, (item) => ({ ...item, body: message.body, edited: message.edited }))
      setNotice(t.chats.notAllowed)
    }
  }

  // Deleted with its comments (asked first); the server also deletes the pictures' files.
  async function remove(message: ChatMessage) {
    if (!chatId || message.seq === null || !window.confirm(t.chats.deleteConfirm)) return
    const result = await deleteMessageAction(community, chatId, message.seq)
    if (result) return setNotice(result.error)
    gone.current = Math.max(gone.current, message.seq)
    setItems((current) => {
      // The post, then every comment under it, then theirs (the broadcast also lists them).
      const gone = new Set([message.seq])
      let grew = true
      while (grew) {
        grew = false
        for (const item of current) {
          if (item.seq !== null && item.replyTo && gone.has(item.replyTo.seq) && !gone.has(item.seq)) {
            gone.add(item.seq)
            grew = true
          }
        }
      }
      return current.filter((item) => item.seq === null || !gone.has(item.seq))
    })
  }

  const loadDetails = useCallback(
    async (seq: number): Promise<ReactionDetail[]> => {
      if (!chatId) return []
      const { data } = await createClient().rpc('reaction_details', { p_community: communityId, p_chat: chatId, p_seq: seq })
      return (data ?? []).map((row) => ({ userId: row.user_id, username: row.username, emoji: row.emoji }))
    },
    [chatId, communityId],
  )

  // The full picture, signed when tapped.
  async function openImage(message: ChatMessage) {
    if (!message.photo) {
      if (message.imageSrc) setViewing({ src: message.imageSrc, verified: message.verified, date: message.photoDate })
      return
    }
    const urls = await signPaths(createClient(), [message.photo.path])
    const src = urls.get(message.photo.path)
    if (src) setViewing({ src, verified: message.verified, date: message.photoDate })
  }

  function press(message: ChatMessage, event: PointerEvent<HTMLElement>) {
    const timer = window.setTimeout(() => setSelected(message), LONG_PRESS_MS)
    const clear = () => window.clearTimeout(timer)
    event.currentTarget.addEventListener('pointerup', clear, { once: true })
    event.currentTarget.addEventListener('pointercancel', clear, { once: true })
  }

  const canWrite = rules.post && !blocked

  // The writing box fits its text (up to its highest), also when the text was put there: an old post
  // being edited, or a kept draft (client feedback 261218: the edit box stayed one line high).
  useLayoutEffect(() => {
    const box = input.current
    if (!box) return
    box.style.height = 'auto'
    box.style.height = `${box.scrollHeight}px`
  }, [draft, editing])

  return (
    <>
      <div
        ref={scroller}
        className={scrollArea}
        onScroll={(event) => {
          const box = event.currentTarget
          if (box.scrollTop < (nearBottom() ? OLDER_AT_PX : OLDER_READING_PX)) void loadOlder()
          if (newerNow.current && box.scrollHeight - box.scrollTop - box.clientHeight < OLDER_AT_PX) void loadNewer()
        }}
      >
        {older ? <p className="pt-4 text-center text-[13px] text-muted">{t.chats.loadingOlder}</p> : null}
        {/* No content-visibility on the messages: their real heights are known before they scroll into
            view. With estimated heights the list jumped while scrolling up, since iPhone Safari does not
            keep the view in place when posts above it change size (client feedback 261212). */}
        <ol ref={list} className="flex flex-col gap-5 px-4 py-4 sm:px-8 lg:px-10">
          {items.map((message) => (
            <li
              key={message.id}
              data-seq={message.seq ?? undefined}
              className="flex gap-3 pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none]"
              onContextMenu={(event) => {
                event.preventDefault()
                if (message.seq !== null) setSelected(message)
              }}
              onPointerDown={(event) => message.seq !== null && press(message, event)}
            >
              {message.authorId ? (
                <Link href={profileHref(message.authorId)} aria-label={message.author}>
                  <Avatar name={message.author} seed={message.authorId} src={message.authorIcon} />
                </Link>
              ) : (
                <Avatar name={message.author} seed={message.mine ? 'me' : message.author} src={message.authorIcon} />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[16px]">
                  {message.authorId ? (
                    <Link href={profileHref(message.authorId)} className="font-bold text-ink hover:underline">
                      {message.author}
                    </Link>
                  ) : (
                    <span className="font-bold">{message.author}</span>
                  )}
                  {message.authorStatus ? <span className="ml-1 text-[14px] text-ink-soft">({message.authorStatus})</span> : null}
                  <span className="ml-2 text-[13px] text-muted">
                    {message.state === 'sent' ? formatPostTime(message.createdAt) : null}
                    {message.edited ? ` · ${t.chats.edited}` : null}
                  </span>
                </p>
                {message.replyTo ? (
                  <div className="mt-1 flex items-center gap-2 border-l-2 border-line-strong pl-2.5 text-[14px] text-muted">
                    {message.replyTo.photo?.src ? (
                      // The commented post's picture, small (a signed thumbnail).
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={message.replyTo.photo.src} alt={t.chats.picture} loading="lazy" decoding="async" draggable={false} className="size-10 shrink-0 rounded-md object-cover" />
                    ) : null}
                    <p className="min-w-0 truncate">
                      {message.replyTo.author}: {message.replyTo.body}
                    </p>
                  </div>
                ) : null}
                {message.body ? <p className={`mt-1 text-[16px] leading-normal whitespace-pre-wrap break-words ${message.state === 'sent' ? '' : 'opacity-60'}`}><MessageText text={message.body} /></p> : null}
                {message.image ? (
                  <figure className="mt-2 w-fit max-w-full">
                    <button type="button" onClick={() => void openImage(message)} aria-label={t.chats.picture} className="block overflow-hidden rounded-xl bg-sunken">
                      {message.imageSrc ? (
                        // A signed thumbnail (private bucket), or the picked image while sending.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={message.imageSrc}
                          alt={message.verified ? t.chats.takenInApp : t.chats.picture}
                          draggable={false}
                          loading="lazy"
                          decoding="async"
                          style={{ maxHeight: IMAGE_MAX_HEIGHT_PX, ...pictureSize(message.photo) }}
                          className={`block h-auto max-w-full object-contain ${message.state === 'sent' ? '' : 'opacity-60'}`}
                        />
                      ) : (
                        <span className="block max-w-full" style={pictureSize(message.photo) ?? { width: IMAGE_THUMB_PX, aspectRatio: '4 / 3' }} />
                      )}
                    </button>
                    <figcaption className={`mt-1 text-[13px] ${photoLabelClass(message.verified)}`}>{photoLabel(message.verified, message.photoDate)}</figcaption>
                  </figure>
                ) : null}
                {message.state === 'sending' ? <p className="mt-1 text-[13px] text-muted">{t.chats.sending}</p> : null}
                {message.state === 'failed' ? (
                  <button type="button" onClick={() => void deliver(message)} className="mt-1 text-[13px] font-semibold text-danger hover:underline">
                    {message.image ? t.chats.pictureFailed : t.chats.notSent}
                  </button>
                ) : null}
                {message.reactions.length > 0 ? (
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    {message.reactions.map((reaction) => (
                      <button
                        key={reaction.emoji}
                        type="button"
                        aria-pressed={reaction.mine}
                        disabled={!rules.react || blocked}
                        onClick={() => react(message, reaction.mine ? null : reaction.emoji)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[14px] ${reaction.mine ? 'border-accent bg-accent/10' : 'border-line'}`}
                      >
                        {reaction.emoji} {reaction.count}
                      </button>
                    ))}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>

        {newer ? <p className="pb-4 text-center text-[13px] text-muted">{t.chats.loadingNewer}</p> : null}
        {notice ? <p className="px-4 pb-2 text-[14px] font-medium text-ink-soft sm:px-8">{notice}</p> : null}
      </div>

      {blocked ? (
        <p className="shrink-0 border-t border-line bg-sunken px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-[15px] text-muted">{t.chats.writingBlocked}</p>
      ) : rules.post ? (
        <form onSubmit={send} className="shrink-0 border-t border-line bg-canvas px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
          {replying || editing ? (
            <p className="mb-2 flex items-center gap-2 rounded-xl bg-rail py-1.5 pr-1 pl-3 text-[14px]">
              <span className="min-w-0 flex-1 truncate">
                <span className="font-semibold">{editing ? t.chats.editing : t.chats.commentOn(replying?.author ?? '')}</span>
                {replying ? <span className="text-muted"> · {replying.body || t.chats.picture}</span> : null}
              </span>
              <button
                type="button"
                aria-label={editing ? t.chats.cancelEdit : t.chats.cancelComment}
                onClick={() => (editing ? stopEdit() : setReplying(null))}
                className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-soft-hover"
              >
                <Icon name="x" className="size-4" />
              </button>
            </p>
          ) : null}
          <div className="flex items-end gap-2">
            {rules.images && !editing ? (
              <button
                type="button"
                aria-label={t.chats.addPicture}
                onClick={() => setPicture(true)}
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-rail text-ink hover:bg-soft-hover"
              >
                <Icon name="plus" />
              </button>
            ) : null}
            <textarea
              ref={input}
              value={draft}
              rows={1}
              maxLength={MESSAGE_MAX}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t.chats.placeholder}
              aria-label={t.chats.message}
              className={`${editing ? 'max-h-[40dvh]' : 'max-h-32'} min-h-11 flex-1 resize-none rounded-3xl border border-line-strong bg-canvas px-4 py-2.5 text-[16px] outline-none focus:border-accent`}
            />
            <button
              type="submit"
              aria-label={t.chats.send}
              disabled={!draft.trim() && !(editing?.image)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-white hover:bg-accent-hover disabled:bg-rail disabled:text-ink/40"
            >
              <Icon name="send" className="size-5" />
            </button>
          </div>
        </form>
      ) : null}

      {selected && selected.seq !== null ? (
        <PostSheet
          message={selected}
          onClose={() => setSelected(null)}
          onCopied={() => setNotice(t.chats.copied)}
          onReply={rules.comment && canWrite && !selected.system ? () => startComment(selected) : null}
          onReact={rules.react && !blocked && !selected.system ? (emoji) => react(selected, emoji) : null}
          onEdit={rules.edit && canWrite && selected.mine ? () => startEdit(selected) : null}
          onDelete={rules.remove && (selected.mine || isAdmin) ? () => void remove(selected) : null}
          loadDetails={selected.reactions.length > 0 ? () => loadDetails(selected.seq as number) : null}
        />
      ) : null}

      {picture ? <PictureSheet communityId={communityId} onClose={() => setPicture(false)} onPick={(shot) => void sendPicture(shot)}
          onFailed={() => {
            setPicture(false)
            setNotice(t.chats.pictureUnreadable)
          }}
        /> : null}
      {viewing ? <ImageViewer {...viewing} onClose={() => setViewing(null)} /> : null}
    </>
  )
}

// send_message's answer: {seq, created_at}.
function savedOf(data: unknown): { seq: number; createdAt: string } | null {
  if (typeof data !== 'object' || data === null) return null
  const { seq, created_at: createdAt } = data as Record<string, unknown>
  return Number.isSafeInteger(seq) && typeof createdAt === 'string' ? { seq: seq as number, createdAt } : null
}
