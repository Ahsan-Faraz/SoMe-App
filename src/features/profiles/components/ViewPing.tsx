'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/browser'

// Records a visit to someone's profile for their "Views" list (client feedback 261214), once each
// time the profile shows. The database skips your own profile and people you may not see, and moves
// a repeat visit at most every 5 minutes. Nothing shows on screen; a failure is not worth a message.
export function ViewPing({ communityId, userId }: { communityId: string; userId: string }) {
  useEffect(() => {
    // A Supabase query runs only once awaited: then() starts it.
    void createClient().rpc('record_profile_view', { p_community: communityId, p_user: userId }).then()
  }, [communityId, userId])
  return null
}
