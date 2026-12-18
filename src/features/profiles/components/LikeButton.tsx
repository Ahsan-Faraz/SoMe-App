'use client'

import { useOptimistic, useState, useTransition } from 'react'
import type { LikeTexts } from '@/features/fields/types'
import { t } from '@/lib/i18n'
import { setLikeAction } from '../actions'

// The like button at the top of someone else's profile (client feedback 261214). Blue to like:
// "Like this profile", or "They liked you, like back" when they already like you. Once liked it is
// grey: "Liked", or "Match!" when you like each other; a tap then takes the like back.
// It changes at once and goes back on its own if the save fails. `save`: how to save it; by default the
// server action, which reloads the profile page (swipe mode saves from the phone instead, 261218).
type Save = (like: boolean) => Promise<{ error: string } | undefined | void>

export function LikeButton({ community, userId, iLike, likesMe, texts, save }: { community: string; userId: string; iLike: boolean; likesMe: boolean; texts: LikeTexts; save?: Save }) {
  const [liked, setLiked] = useOptimistic(iLike)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const label = liked ? (likesMe ? texts.match : texts.liked) : likesMe ? texts.likeBack : texts.likeButton
  return (
    <div className="mb-2 grid justify-items-center gap-1">
      <button
        type="button"
        aria-pressed={liked}
        title={liked ? t.likes.unlikeHint : undefined}
        onClick={() => {
          const next = !liked
          setError(null)
          startTransition(async () => {
            setLiked(next)
            const result = await (save ? save(next) : setLikeAction(community, userId, next))
            if (result) setError(result.error)
          })
        }}
        className={`min-h-9 max-w-full rounded-full px-6 text-[15px] font-semibold transition-colors ${
          liked ? 'bg-soft text-ink-soft hover:bg-soft-hover' : 'bg-accent text-white hover:bg-accent/90'
        }`}
      >
        {label}
      </button>
      {error ? (
        <p role="alert" className="text-[14px] text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
