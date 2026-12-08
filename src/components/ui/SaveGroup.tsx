'use client'

import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react'

// Several forms on one screen, each with its own Save button. Whichever Save is pressed also saves
// the other forms' unsaved changes first, so text typed in one part is never lost by pressing the
// other part's Save (client feedback 261208: the start page info text on community settings).
type Saver = { dirty: () => boolean; save: () => Promise<boolean> }

const Group = createContext<Set<Saver> | null>(null)

export function SaveGroup({ children }: { children: ReactNode }) {
  const [savers] = useState(() => new Set<Saver>())
  return <Group value={savers}>{children}</Group>
}

// Joins the form to the screen's group (if any). dirty: has unsaved changes. save: saves them and
// says whether that worked. Returns saveOthers: saves every other form with changes; false if one
// of them failed (that form shows its own message).
export function useSaveGroup(dirty: () => boolean, save: () => Promise<boolean>): () => Promise<boolean> {
  const savers = use(Group)
  const latest = useRef({ dirty, save })
  useEffect(() => {
    latest.current = { dirty, save }
  })
  const [self] = useState<Saver>(() => ({ dirty: () => latest.current.dirty(), save: () => latest.current.save() }))

  useEffect(() => {
    if (!savers) return
    savers.add(self)
    return () => {
      savers.delete(self)
    }
  }, [savers, self])

  return async () => {
    if (!savers) return true
    const others = [...savers].filter((saver) => saver !== self && saver.dirty())
    const results = await Promise.all(others.map((saver) => saver.save()))
    return results.every(Boolean)
  }
}
