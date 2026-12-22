'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

// Keeps a chat at its newest message while the reader is there (client feedback 261115: chats
// opened at the oldest messages on the iPhone). The first scroll to the bottom may run before pictures
// and link previews have their real height, and a screen kept alive in the background is laid out
// again when it is shown. So whenever the list or the scroll box changes size, it goes back to the
// bottom, unless the reader has scrolled up to read.
//
// Only the reader scrolling up lets go of the bottom. The list growing does not: a scroll event can
// arrive after more was added, and looked like reading back (261219: chats opened in a random place).
//
// Reading back, the message at the top of the screen stays where it is when something changes size
// (client feedback 261218: long threads jumped while older pictures loaded the first time). iPhone
// Safari has no scroll anchoring of its own, so this is done here for every browser: the top message
// and its place are noted on scroll, and put back after a change of size.
//
// Shown again after another page: the chat is at its newest message. Next.js keeps the page alive but
// moves it in the document, and the browser then forgets its scroll position (261219: chats came back
// at the first post).
// No timers: one ResizeObserver and one passive scroll listener per open chat.
// canStick: false while the newest messages are not loaded yet (the bottom is not the end). Such a chat
// comes back where the reader left it.
// startAtBottom: the chat opens at its newest message (not at the first unread one). Only its first
// value counts: the page is read again while the chat is open, and that must not move it.
// Returns stick(follow): the chat itself just scrolled, to the newest message (true) or to another one
// (false); which of the two can't be told from the position alone.
export function useStickToBottom(
  scroller: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  nearPx: number,
  canStick: () => boolean = () => true,
  startAtBottom = true,
): (follow: boolean) => void {
  const allowed = useRef(canStick)
  const stuck = useRef(startAtBottom)
  const top = useRef<Element | null>(null) // the message at the top of the screen
  const topAt = useRef(0) // its distance from the top of the scroll box
  const wasHidden = useRef(false)

  useEffect(() => {
    allowed.current = canStick
  })

  // Shown again: at the bottom, or where the reader left it, before the screen is drawn.
  useLayoutEffect(() => {
    const element = scroller.current
    if (!element || !wasHidden.current) return
    wasHidden.current = false
    if (allowed.current()) {
      stuck.current = true
      element.scrollTop = element.scrollHeight
    } else if (top.current?.isConnected) {
      element.scrollTop += top.current.getBoundingClientRect().top - element.getBoundingClientRect().top - topAt.current
    }
  }, [scroller])

  useEffect(() => {
    const element = scroller.current
    const inner = content.current
    if (!element || !inner) return
    let last = element.scrollTop

    // The first message whose bottom is below the top of the box (messages are in order: halving).
    const note = () => {
      const boxTop = element.getBoundingClientRect().top
      const items = inner.children
      let low = 0
      let high = items.length - 1
      let found: Element | null = null
      while (low <= high) {
        const middle = (low + high) >> 1
        const item = items.item(middle)
        if (!item) break
        if (item.getBoundingClientRect().bottom > boxTop) {
          found = item
          high = middle - 1
        } else {
          low = middle + 1
        }
      }
      top.current = found
      if (found) topAt.current = found.getBoundingClientRect().top - boxTop
    }

    const onScroll = () => {
      if (element.clientHeight === 0) return // hidden: nothing to measure
      const now = element.scrollTop
      const atBottom = element.scrollHeight - now - element.clientHeight < nearPx
      if (!allowed.current()) stuck.current = false
      else if (atBottom) stuck.current = true
      else if (now < last - 1) stuck.current = false
      last = now
      if (!stuck.current) note()
    }
    const observer = new ResizeObserver(() => {
      if (element.clientHeight === 0) return
      if (stuck.current && allowed.current()) {
        element.scrollTop = element.scrollHeight
      } else if (!top.current?.isConnected) {
        note()
      } else {
        const moved = top.current.getBoundingClientRect().top - element.getBoundingClientRect().top - topAt.current
        if (Math.abs(moved) >= 1) element.scrollTop += moved
      }
      last = element.scrollTop
    })
    observer.observe(element)
    observer.observe(inner)
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', onScroll)
      // Hidden now (kept alive), not React running the effect twice in development.
      if (element.clientHeight === 0) wasHidden.current = true
    }
  }, [scroller, content, nearPx])

  return useCallback((follow: boolean) => {
    stuck.current = follow
    top.current = null // noted again at the new place
  }, [])
}
