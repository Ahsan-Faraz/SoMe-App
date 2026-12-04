'use client'

import { useEffect } from 'react'
import { setPageDefault, type ThemeChoice } from '@/lib/theme'

// The community's default colour scheme (client feedback 261205): shown unless the member picked
// their own, and remembered so the next visit's first paint is already right.
export function ThemeDefault({ community, scheme }: { community: string; scheme: ThemeChoice }) {
  useEffect(() => setPageDefault(community, scheme), [community, scheme])
  return null
}
