'use client'

import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

const HOLD_MS = 450
export const holdable = 'select-none [-webkit-touch-callout:none]'

// Press and hold on a choice, next to its normal tap. The tap that ends the hold is dropped. A right
// click or the keyboard's menu key does the same on a computer. Scrolling cancels the hold.
// Spread hold(action) on the button or label.
export function useHold() {
  const timer = useRef(0)
  const held = useRef(false)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (action: () => void) => {
    const run = () => {
      window.clearTimeout(timer.current)
      if (held.current) return
      held.current = true
      action()
    }
    const cancel = () => window.clearTimeout(timer.current)
    return {
      onPointerDown: (event: PointerEvent) => {
        cancel()
        held.current = false
        if (event.button === 0) timer.current = window.setTimeout(run, HOLD_MS)
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onPointerLeave: cancel,
      // Android sends this for a long press too, sometimes before our own time is up: run() counts once.
      onContextMenu: (event: MouseEvent) => {
        event.preventDefault()
        run()
      },
      // The menu key has no press before it.
      onKeyDown: () => {
        held.current = false
      },
      onClickCapture: (event: MouseEvent) => {
        if (!held.current || event.detail === 0) return // detail 0: the keyboard
        event.preventDefault()
        event.stopPropagation()
      },
    }
  }
}
