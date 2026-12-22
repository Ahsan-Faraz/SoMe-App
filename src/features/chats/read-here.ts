// Chats read in this tab, up to the time of their newest post on screen. The chat list is loaded (or
// kept alive) before the read mark is saved, so it would still show a chat you just left as unread
// (client feedback 261220). Both times are the database's, so the phone's clock doesn't matter.

const readUpTo = new Map<string, number>()
const listeners = new Set<() => void>()
let version = 0

export function readHere(chatId: string, newestPost: string) {
  const at = Date.parse(newestPost)
  if (Number.isNaN(at) || at <= (readUpTo.get(chatId) ?? 0)) return
  readUpTo.set(chatId, at)
  version++
  listeners.forEach((listener) => listener())
}

// Nothing newer than what was read here.
export const isReadHere = (chatId: string, lastMessageAt: string | null) => lastMessageAt !== null && Date.parse(lastMessageAt) <= (readUpTo.get(chatId) ?? 0)

// For useSyncExternalStore: the list shows the change at once.
export function onReadHere(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const readHereVersion = () => version
