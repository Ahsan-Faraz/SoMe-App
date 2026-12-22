import type { ReactNode } from 'react'

// Simple Markdown for texts an admin writes (terms and privacy, client feedback 261219): # headings,
// - and 1. lists, **bold**, *italic*, [text](link) and plain web addresses. An empty line starts a new
// paragraph; a single line break stays one. It builds React elements, never HTML, and links only go to
// web, email and own-site addresses, so a text can't carry a script. Anything else shows as typed.

type Block = { kind: 'h'; level: number; text: string } | { kind: 'ul' | 'ol'; start: number; items: string[] } | { kind: 'p'; text: string }

function toBlocks(text: string): Block[] {
  const blocks: Block[] = []
  let open: Block | null = null // the paragraph or list the next line may belong to
  for (const line of text.split(/\r\n|\r|\n/).map((raw) => raw.trim())) {
    const heading = /^(#{1,6})\s+(.+)$/.exec(line)
    const bullet = /^[-*•]\s+(.+)$/.exec(line)
    const numbered = /^(\d{1,4})[.)]\s+(.+)$/.exec(line)
    if (!line) {
      open = null
    } else if (heading) {
      blocks.push({ kind: 'h', level: heading[1]!.length, text: heading[2]! })
      open = null
    } else if (bullet || numbered) {
      const kind = bullet ? 'ul' : 'ol'
      const item = bullet ? bullet[1]! : numbered![2]!
      if (open && open.kind === kind) {
        open.items.push(item)
      } else {
        // Numbers go on from the first one, also when empty lines split the list.
        open = { kind, start: numbered ? Number(numbered[1]) : 1, items: [item] }
        blocks.push(open)
      }
    } else if (open?.kind === 'p') {
      open.text += `\n${line}`
    } else if (open) {
      open.items[open.items.length - 1] += `\n${line}`
    } else {
      open = { kind: 'p', text: line }
      blocks.push(open)
    }
  }
  return blocks
}

const INLINE = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^[\]]+)\]\(([^()\s]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/g
const SAFE_LINK = /^(https?:\/\/|mailto:|\/(?![/\\]))/i

function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = []
  let end = 0
  for (const match of text.matchAll(INLINE)) {
    const [whole, bold, italic, label, target, address] = match
    const href = target ?? address
    if (target && !SAFE_LINK.test(target)) continue
    parts.push(text.slice(end, match.index))
    const key = match.index
    if (bold) parts.push(<strong key={key} className="font-bold text-ink">{inline(bold)}</strong>)
    else if (italic) parts.push(<em key={key}>{inline(italic)}</em>)
    else
      parts.push(
        <a key={key} href={href} {...(/^http/i.test(href ?? '') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="font-semibold text-accent underline">
          {label ?? address}
        </a>,
      )
    end = match.index + whole.length
  }
  parts.push(text.slice(end))
  return parts
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="grid gap-4 text-[16px] leading-relaxed break-words text-ink-soft [&>*]:min-w-0">
      {toBlocks(text).map((block, index) => {
        if (block.kind === 'h') {
          // The screen's title is the h1.
          if (block.level === 1) return <h2 key={index} className="mt-3 text-[21px] font-bold text-ink first:mt-0">{inline(block.text)}</h2>
          if (block.level === 2) return <h3 key={index} className="-mb-2 mt-2 text-[17px] font-bold text-ink first:mt-0">{inline(block.text)}</h3>
          return <h4 key={index} className="-mb-2 text-[16px] font-bold text-ink">{inline(block.text)}</h4>
        }
        if (block.kind === 'p') return <p key={index} className="whitespace-pre-line">{inline(block.text)}</p>
        const items = block.items.map((item, n) => <li key={n} className="whitespace-pre-line">{inline(item)}</li>)
        return block.kind === 'ul' ? (
          <ul key={index} className="grid list-disc gap-1 pl-6">{items}</ul>
        ) : (
          <ol key={index} start={block.start} className="grid list-decimal gap-1 pl-7">{items}</ol>
        )
      })}
    </div>
  )
}
