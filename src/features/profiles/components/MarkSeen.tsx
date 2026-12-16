'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { markSocialSeen } from '../useSocialCounts'

// On your likes or visitors list (client feedback 261214): opening it clears its "+" on your profile
// and the mark on your icon. Likes are cleared again when you leave, so likes that came in while
// the list was open are not new afterwards either. Shown again later (pages stay alive): reload it.
export function MarkSeen({ communityId, kind }: { communityId: string; kind: 'likes' | 'views' }) {
  const router = useRouter()
  const shown = useRef(false)
  useEffect(() => {
    void markSocialSeen(communityId, kind)
    if (shown.current) router.refresh()
    shown.current = true
    return () => {
      if (kind === 'likes') void markSocialSeen(communityId, kind)
    }
  }, [communityId, kind, router])
  return null
}
