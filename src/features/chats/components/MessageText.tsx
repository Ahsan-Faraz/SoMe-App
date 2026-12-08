'use client'

import { useRouter } from 'next/navigation'
import { Fragment, type MouseEvent } from 'react'

// http(s) addresses in a message; a full stop, comma or bracket right after one is not part of it.
const URL_PATTERN = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’]/g

// A message's text with its web addresses as links (client feedback 261208: the link in the "I linked
// my profile to yours" message). An address on this site opens inside the app, so the home-screen
// app on iPhone stays in the app; others open in a new tab.
export function MessageText({ text }: { text: string }) {
  const router = useRouter()
  const parts: { text: string; url: boolean }[] = []
  let last = 0
  for (const match of text.matchAll(URL_PATTERN)) {
    const at = match.index ?? 0
    if (at > last) parts.push({ text: text.slice(last, at), url: false })
    parts.push({ text: match[0], url: true })
    last = at + match[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last), url: false })

  const open = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    event.preventDefault()
    let url: URL
    try {
      url = new URL(href)
    } catch {
      return
    }
    if (url.origin === window.location.origin) router.push(`${url.pathname}${url.search}${url.hash}`)
    else window.open(url.href, '_blank', 'noopener,noreferrer')
  }

  return parts.map((part, index) =>
    part.url ? (
      <a key={index} href={part.text} rel="noopener noreferrer" onClick={(event) => open(event, part.text)} className="break-all text-accent underline">
        {part.text}
      </a>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    ),
  )
}
