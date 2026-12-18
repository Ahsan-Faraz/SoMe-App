'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { markSocialSeen } from '../useSocialCounts'

// On your likes or visitors list (client feedback 261214): opening it clears its "+" on your profile
// and the mark on your icon. Likes are cleared again when you leave, so likes that came in while
// the list was open are not new afterwards either.
//
// The list is marked seen only after its rows were read for this showing (`renderedAt`, from the
// server render), so new rows still show as new (grey, 261218). Shown again later (pages stay
// alive): it reloads, and the reloaded rows are marked seen when they arrive.
export function MarkSeen({ communityId, kind, renderedAt }: { communityId: string; kind: 'likes' | 'views'; renderedAt: number }) {
  const router = useRouter()
  const visible = useRef(false)
  const hidden = useRef(false) // it was off screen (not just React running the effect twice)
  const marked = useRef<number | null>(null)

  useEffect(() => {
    visible.current = true
    if (hidden.current) router.refresh()
    hidden.current = false
    return () => {
      visible.current = false
      setTimeout(() => {
        if (visible.current) return
        hidden.current = true
        if (kind === 'likes') void markSocialSeen(communityId, kind)
      }, 0)
    }
  }, [communityId, kind, router])

  useEffect(() => {
    if (marked.current === renderedAt) return
    marked.current = renderedAt
    void markSocialSeen(communityId, kind)
  }, [communityId, kind, renderedAt])

  return null
}
