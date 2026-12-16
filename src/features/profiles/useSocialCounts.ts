'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/browser'
import { toSocial, type Social } from './social'

// Your own likes and new visitors, for the counters on your profile and the marks on your icon in
// the Chats, Profiles and Ads headers. Pages stay alive between visits (Activity), so the numbers are
// read again each time a screen shows (its effects run again) and when the app comes back to the
// front. Screens that show at the same time share one request.

const SHARE_MS = 2000
let shared: { key: string; at: number; promise: Promise<Social | null> } | null = null
// Opening a list marks it seen; a read started meanwhile would bring the old count back.
let marking: Promise<unknown> = Promise.resolve()
// Screens showing now (the side rail stays on screen): read again once a list is marked seen.
const listeners = new Set<() => void>()

function readCounts(communityId: string, userId: string): Promise<Social | null> {
  const key = `${communityId}:${userId}`
  if (shared && shared.key === key && Date.now() - shared.at < SHARE_MS) return shared.promise
  const promise = marking.then(async () => {
    const { data, error } = await createClient().rpc('profile_social', { p_community: communityId, p_user: userId })
    return error ? null : toSocial(data)
  })
  shared = { key, at: Date.now(), promise }
  return promise
}

// The likes list ('likes') or the visitors list ('views') was opened: nothing in it is new any more.
export function markSocialSeen(communityId: string, kind: 'likes' | 'views'): Promise<unknown> {
  shared = null
  marking = marking.then(() => createClient().rpc('mark_social_seen', { p_community: communityId, p_kind: kind }))
  void marking.then(() => listeners.forEach((listener) => listener()))
  return marking
}

// `initial`: what the server read for this paint (your own profile); the first showing uses it.
export function useSocialCounts(communityId: string | null, userId: string | null, initial: Social | null = null): Social | null {
  const [read, setRead] = useState<Social | null>(null)
  const first = useRef(initial !== null)

  useEffect(() => {
    if (!communityId || !userId) return
    let live = true
    const load = () => void readCounts(communityId, userId).then((counts) => live && counts && setRead(counts))
    if (first.current) first.current = false
    else load()
    const onShow = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onShow)
    listeners.add(load)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', onShow)
      listeners.delete(load)
    }
  }, [communityId, userId])

  return read ?? initial
}
