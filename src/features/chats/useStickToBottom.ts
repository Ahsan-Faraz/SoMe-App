'use client'

import { useEffect, useRef, type RefObject } from 'react'

// Keeps a chat at its newest message while the reader is there (client feedback 261115: chats
// opened at the oldest messages on the iPhone). The first scroll to the bottom may run before pictures
// and link previews have their real height, and a screen kept alive in the background is laid out
// again when it is shown. So whenever the list or the scroll box changes size, it goes back to the
// bottom, unless the reader has scrolled up to read.
//
// Reading back, the message at the top of the screen stays where it is when something changes size
// (client feedback 261218: long threads jumped while older pictures loaded the first time). iPhone
// Safari has no scroll anchoring of its own, so this is done here for every browser: the top message
// and its place are noted on scroll, and put back after a change of size.
// No timers: one ResizeObserver and one passive scroll listener per open chat.
// canStick: false while the newest messages are not loaded yet (the bottom is not the end).
// startAtBottom: the chat opens at its newest message (not at the first unread one). Decided up front,
// not measured: a page set up before it has a height would measure wrong (it stopped following).
export function useStickToBottom(
  scroller: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  nearPx: number,
  canStick: () => boolean = () => true,
  startAtBottom = true,
) {
  const allowed = useRef(canStick)
  const shown = useRef(false) // shown before (pages stay alive): then where the reader really is counts
  useEffect(() => {
    allowed.current = canStick
  })
  useEffect(() => {
    const element = scroller.current
    const inner = content.current
    if (!element || !inner) return
    const atBottom = () => allowed.current() && element.scrollHeight - element.scrollTop - element.clientHeight < nearPx
    const measured = shown.current && element.clientHeight > 0
    shown.current = true
    let stuck = measured ? atBottom() : allowed.current() && startAtBottom
    let top: Element | null = null // the message at the top of the screen
    let topAt = 0 // its distance from the top of the scroll box

    // The first message whose bottom is below the top of the box (messages are in order: halving).
    const note = () => {
      const boxTop = element.getBoundingClientRect().top
      const items = inner.children
      let low = 0
      let high = items.length - 1
      top = null
      while (low <= high) {
        const middle = (low + high) >> 1
        const item = items.item(middle)
        if (!item) break
        if (item.getBoundingClientRect().bottom > boxTop) {
          top = item
          high = middle - 1
        } else {
          low = middle + 1
        }
      }
      if (top) topAt = top.getBoundingClientRect().top - boxTop
    }

    const onScroll = () => {
      stuck = atBottom()
      if (!stuck) note()
    }
    const observer = new ResizeObserver(() => {
      if (stuck) {
        element.scrollTop = element.scrollHeight
        return
      }
      if (!top || !top.isConnected) return note()
      const moved = top.getBoundingClientRect().top - element.getBoundingClientRect().top - topAt
      if (Math.abs(moved) >= 1) element.scrollTop += moved
    })
    if (!stuck) note()
    observer.observe(element)
    observer.observe(inner)
    element.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', onScroll)
    }
  }, [scroller, content, nearPx, startAtBottom])
}
