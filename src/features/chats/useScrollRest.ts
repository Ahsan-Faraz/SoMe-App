'use client'

import { useCallback, useEffect, useRef, type RefObject } from 'react'

// At the same place this long, and drawn there this many times: the glide after a flick is over.
// Both: while the page is busy time passes without a move, and some phones draw 120 times a second.
const REST_MS = 150
const REST_FRAMES = 6
// At the very top the iPhone bounces first, and the position may stay 0 while it does.
const BOUNCE_MS = 600

// Waits until the reader's scrolling has stopped: no finger on the box and no glide after a flick.
// An iPhone keeps its own scroll position while it glides and drops the one the page sets. Older posts
// added above during a glide then moved the reader up by their whole height, which loaded even older
// ones, and so on: a jump almost to the start of the chat (client feedback 261223).
// Nothing runs between two waits; a hidden page draws no frames, so there it waits until shown.
export function useScrollRest(scroller: RefObject<HTMLElement | null>): () => Promise<void> {
  const touching = useRef(false)

  useEffect(() => {
    const element = scroller.current
    if (!element) return
    const onTouch = (event: TouchEvent) => {
      touching.current = event.touches.length > 0
    }
    const events = ['touchstart', 'touchend', 'touchcancel'] as const
    for (const name of events) element.addEventListener(name, onTouch, { passive: true })
    return () => {
      touching.current = false
      for (const name of events) element.removeEventListener(name, onTouch)
    }
  }, [scroller])

  return useCallback(
    () =>
      new Promise<void>((resolve) => {
        let last = scroller.current?.scrollTop
        let still = 0
        let since = performance.now()
        const look = () => {
          const now = scroller.current?.scrollTop
          if (touching.current || now !== last) {
            still = 0
            since = performance.now()
          } else still++
          last = now
          if (still >= REST_FRAMES && performance.now() - since >= (now !== undefined && now <= 0 ? BOUNCE_MS : REST_MS)) resolve()
          else requestAnimationFrame(look)
        }
        requestAnimationFrame(look)
      }),
    [scroller],
  )
}
