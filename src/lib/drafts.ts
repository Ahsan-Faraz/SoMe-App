'use client'

import { useEffect, useEffectEvent, useRef } from 'react'

// Text typed but not sent or saved yet, kept on this device (client feedback 261212). On a phone,
// switching to another app may close the page; without this, a half-written message or profile text
// was gone when you came back. Each draft is kept per login (the key starts with the user id), for a
// week at most, and all of them are dropped at logout (clearDrafts), so the next person on a shared
// device never sees them. Nothing leaves the device.

const PREFIX = 'some:draft:'
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

type Stored<T> = { at: number; value: T }

export function readDraft<T>(key: string): T | null {
  try {
    const stored = JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') as Stored<T> | null
    if (!stored || typeof stored.at !== 'number' || Date.now() - stored.at > MAX_AGE_MS) {
      if (stored) localStorage.removeItem(PREFIX + key)
      return null
    }
    return stored.value
  } catch {
    return null
  }
}

export function writeDraft<T>(key: string, value: T | null) {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key)
    else localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), value } satisfies Stored<T>))
  } catch {
    // Storage full or blocked: the draft is simply not kept.
  }
}

// At logout: every draft on this device.
export function clearDrafts() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key)
  } catch {
    // Storage blocked: nothing was kept.
  }
}

// Keeps `value` under `key` while it is not `empty`, and hands a kept one back once (restore) when
// the screen opens. paused: leave the kept draft alone (e.g. while an old post is being edited).
// key null: nothing is kept.
export function useDraft<T>(key: string | null, value: T, { empty, paused = false, restore }: { empty: boolean; paused?: boolean; restore: (value: T) => void }) {
  const onRestore = useEffectEvent(restore)
  // The first write after opening would carry the value from before the restore: skip it.
  const skip = useRef(true)
  // Compared as text: a value rebuilt on every render (an object) is written only when it changes.
  const text = JSON.stringify(value)

  useEffect(() => {
    skip.current = true
    if (!key) return
    const kept = readDraft<T>(key)
    if (kept !== null) onRestore(kept)
  }, [key])

  useEffect(() => {
    if (skip.current) {
      skip.current = false
      return
    }
    if (!key || paused) return
    writeDraft(key, empty ? null : (JSON.parse(text) as T))
  }, [key, text, empty, paused])
}
