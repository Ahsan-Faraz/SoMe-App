'use client'

import { useEffect } from 'react'
import { recordActivityAction } from '../actions'

const EVERY_MS = 5 * 60 * 1000
const KEY = 'activity-ping'

// "Last activity" on profiles (client feedback 261208): while the app is open and in front, tell the
// server at most every 5 minutes (shared by all tabs through localStorage). Renders nothing.
export function ActivityPing({ community }: { community: string }) {
  useEffect(() => {
    const key = `${KEY}:${community}`
    const ping = () => {
      if (document.visibilityState !== 'visible') return
      const last = Number(localStorage.getItem(key) ?? 0)
      if (Date.now() - last < EVERY_MS) return
      localStorage.setItem(key, String(Date.now()))
      recordActivityAction(community).catch(() => localStorage.removeItem(key))
    }
    ping()
    const timer = window.setInterval(ping, EVERY_MS)
    document.addEventListener('visibilitychange', ping)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', ping)
    }
  }, [community])
  return null
}
