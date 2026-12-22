import { useCallback, useEffect, useRef } from 'react'

// Back from a person lands where you were in the list (client feedback 261219). Opening a person notes
// the list's place for this tab; the next time the list shows, it returns there once. The person's row
// goes back to the same height on the screen; when they left the list (approved, removed), the page
// scrolls to where it was. Pages load until the place is reached, if the list had to start over.
type Place = { id: string; top: number; y: number; search: string }

const SETTLE_FRAMES = 10 // the router resets the scroll just after the list shows, and rows get their real height

export function useReturnPlace({ path, search, count, done, loadMore }: { path: string; search: string; count: number; done: boolean; loadMore: () => Promise<void> }) {
  const list = useRef<HTMLUListElement>(null)
  const place = useRef<Place | null>(null)
  const key = `roster-place:${path}`

  const remember = useCallback(
    (id: string, row: HTMLElement) => sessionStorage.setItem(key, JSON.stringify({ id, top: row.getBoundingClientRect().top, y: window.scrollY, search } satisfies Place)),
    [key, search],
  )

  // Runs each time the list shows (pages stay alive between visits).
  useEffect(() => {
    const saved = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    if (saved) place.current = JSON.parse(saved) as Place
    // Your own scrolling wins over a place still being restored.
    const stop = () => (place.current = null)
    const events = ['wheel', 'touchstart', 'keydown'] as const
    for (const type of events) window.addEventListener(type, stop, { passive: true })
    return () => {
      for (const type of events) window.removeEventListener(type, stop)
    }
  }, [key])

  useEffect(() => {
    const target = place.current
    if (!target) return
    if (target.search !== search) {
      place.current = null
      return
    }
    let frame = 0
    let frames = 0
    const settle = () => {
      if (place.current !== target) return
      const row = list.current?.querySelector<HTMLElement>(`[data-person="${target.id}"]`)
      if (row) window.scrollBy(0, row.getBoundingClientRect().top - target.top)
      else if (!done && document.documentElement.scrollHeight < target.y + window.innerHeight) return void loadMore()
      else window.scrollTo(0, target.y)
      if (++frames < SETTLE_FRAMES) frame = requestAnimationFrame(settle)
      else place.current = null
    }
    frame = requestAnimationFrame(settle)
    return () => cancelAnimationFrame(frame)
  }, [count, done, loadMore, search])

  return { list, remember }
}
