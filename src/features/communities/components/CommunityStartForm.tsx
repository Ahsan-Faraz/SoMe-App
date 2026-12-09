'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition, type FormEvent } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { GrowingTextarea } from '@/components/ui/GrowingTextarea'
import { useSaveGroup } from '@/components/ui/SaveGroup'
import { t } from '@/lib/i18n'
import { START_ABOUT_MAX, START_SUBTITLE_MAX, START_TITLE_MAX } from '@/lib/limits'
import { saveCommunityStartAction } from '../actions'
import { uploadStartImage } from '../upload'

const field = 'w-full min-w-0 rounded-xl border border-line-strong bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent'

export type StartPageInitial = {
  title: string
  headline: string
  about: string
  listed: boolean
  heroSrc: string
  heroUploaded: boolean
  aboutSrc: string // the second image (client feedback 261205)
  aboutUploaded: boolean
}

// What happens to the image on Save: kept, a new file (uploaded on Save), or the built-in picture.
type ImageChoice = { kind: 'keep' } | { kind: 'new'; file: File; preview: string } | { kind: 'default' }

// The community start page (/{community}, client guide 261123), on the community settings screen:
// headline, subheadline, the two images (client feedback 261205) and info text. Images go to Storage
// only on Save, so picking and changing your mind leaves no files behind.
export function CommunityStartForm({ community, communityId, initial }: { community: string; communityId: string; initial: StartPageInitial }) {
  const router = useRouter()
  const [texts, setTexts] = useState({ title: initial.title, headline: initial.headline, about: initial.about, listed: initial.listed })
  const [savedTexts, setSavedTexts] = useState(texts) // what the server has, to tell unsaved changes
  const [image, setImage] = useState<ImageChoice>({ kind: 'keep' })
  const [aboutImage, setAboutImage] = useState<ImageChoice>({ kind: 'keep' })
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  const setText = (change: Partial<typeof texts>) => {
    setMessage(null)
    setTexts((current) => ({ ...current, ...change }))
  }
  const choose = (set: (choice: ImageChoice) => void) => (choice: ImageChoice) => {
    setMessage(null)
    set(choice)
  }

  // Saves the start page; true when it worked. Also run by the other Save on the screen (SaveGroup).
  async function persist(): Promise<boolean> {
    let paths: [string | null | undefined, string | null | undefined]
    try {
      // Both new images upload at once.
      paths = await Promise.all([pathOf(communityId, image), pathOf(communityId, aboutImage)])
    } catch {
      setMessage({ error: true, text: t.settings.startImageFailed })
      return false
    }
    const [heroPath, aboutPath] = paths
    const sent = texts
    const result = await saveCommunityStartAction(community, {
      ...sent,
      ...(heroPath === undefined ? {} : { image: heroPath }),
      ...(aboutPath === undefined ? {} : { aboutImage: aboutPath }),
    })
    if (result) {
      setMessage({ error: true, text: result.error })
      return false
    }
    setSavedTexts(sent)
    setImage({ kind: 'keep' })
    setAboutImage({ kind: 'keep' })
    setMessage({ error: false, text: t.settings.saved })
    return true
  }

  const dirty = () =>
    image.kind !== 'keep' ||
    aboutImage.kind !== 'keep' ||
    texts.title !== savedTexts.title ||
    texts.headline !== savedTexts.headline ||
    texts.about !== savedTexts.about ||
    texts.listed !== savedTexts.listed
  const saveOthers = useSaveGroup(dirty, persist)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      // The settings below have their own Save: unsaved changes there are saved too (client feedback 261208).
      const othersSaved = await saveOthers()
      const ok = await persist()
      if (ok && !othersSaved) setMessage({ error: true, text: t.settings.otherNotSaved })
    })
  }

  return (
    <form onSubmit={save} className="mx-auto grid max-w-xl grid-cols-1 gap-5 px-4 pt-6 sm:px-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-bold tracking-wide text-muted uppercase">{t.settings.startPage}</h2>
        <Link
          href={`/${community}`}
          target="_blank"
          // A new tab keeps unsaved edits here; the home-screen app on iPhone shows a new tab as
          // Safari's sheet (X and a browser bar), so there the page opens inside the app.
          onClick={(event) => {
            if (window.matchMedia('(display-mode: standalone)').matches) {
              event.preventDefault()
              router.push(`/${community}`)
            }
          }}
          className="text-[14px] font-semibold text-accent hover:underline"
        >
          {t.settings.startView}
        </Link>
      </div>

      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.settings.startTitle}
        <span className="font-normal text-ink-soft">{t.settings.startTitleHint}</span>
        <input value={texts.title} maxLength={START_TITLE_MAX} onChange={(event) => setText({ title: event.target.value })} className={`${field} h-12`} />
      </label>

      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.settings.startSubtitle}
        <input value={texts.headline} maxLength={START_SUBTITLE_MAX} onChange={(event) => setText({ headline: event.target.value })} className={`${field} h-12`} />
      </label>

      <StartImagePicker
        title={t.settings.startImage}
        hint={t.settings.startImageHint}
        choice={image}
        savedSrc={initial.heroUploaded ? initial.heroSrc : null}
        onChoose={choose(setImage)}
      />

      <label className="grid gap-1.5 text-[14px] font-semibold">
        {t.settings.startAbout}
        <span className="font-normal text-ink-soft">{t.settings.startAboutHint}</span>
        <GrowingTextarea
          value={texts.about}
          maxLength={START_ABOUT_MAX + 200}
          rows={6}
          onChange={(event) => setText({ about: event.target.value })}
          className={`${field} min-h-36 py-2.5 leading-normal`}
        />
      </label>

      <StartImagePicker
        title={t.settings.startAboutImage}
        hint={t.settings.startAboutImageHint}
        choice={aboutImage}
        savedSrc={initial.aboutUploaded ? initial.aboutSrc : null}
        onChoose={choose(setAboutImage)}
      />

      <label className="flex items-start gap-3 rounded-2xl bg-sunken p-4 text-[16px]">
        <input type="checkbox" checked={texts.listed} onChange={(event) => setText({ listed: event.target.checked })} className="mt-1" />
        <span>
          {t.settings.startListed}
          <span className="block text-[14px] text-ink-soft">{t.settings.startListedHint}</span>
        </span>
      </label>

      {message ? (
        <p role={message.error ? 'alert' : 'status'} className={`text-[15px] font-semibold ${message.error ? 'text-danger' : 'text-ink-soft'}`}>
          {message.text}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className={`${buttonClass('primary')} disabled:opacity-50`}>
        {pending ? t.settings.saving : t.settings.startSave}
      </button>
    </form>
  )
}

// What Save sends for one image: undefined = keep, null = the built-in picture, or the new upload.
async function pathOf(communityId: string, choice: ImageChoice): Promise<string | null | undefined> {
  if (choice.kind === 'new') return uploadStartImage(communityId, choice.file)
  return choice.kind === 'default' ? null : undefined
}

// One start page image: its preview (a file just picked, or the admin's saved image), "Choose image"
// and "Use built-in picture". savedSrc: the admin's own saved image, null when the built-in one shows.
function StartImagePicker({
  title,
  hint,
  choice,
  savedSrc,
  onChoose,
}: {
  title: string
  hint: string
  choice: ImageChoice
  savedSrc: string | null
  onChoose: (choice: ImageChoice) => void
}) {
  const preview = choice.kind === 'new' ? choice.preview : choice.kind === 'default' ? null : savedSrc
  const newPreview = choice.kind === 'new' ? choice.preview : null
  useEffect(() => (newPreview ? () => URL.revokeObjectURL(newPreview) : undefined), [newPreview])

  return (
    <div className="grid gap-1.5">
      <p className="text-[14px] font-semibold">{title}</p>
      <p className="text-[14px] text-ink-soft">{hint}</p>
      {preview ? (
        // A file just picked (a local preview) or the admin's image in the public bucket.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="aspect-video w-full rounded-2xl object-cover" />
      ) : (
        <p className="rounded-2xl bg-sunken p-4 text-[14px] text-ink-soft">{t.settings.startImageDefault}</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className={`${buttonClass('secondary')} cursor-pointer focus-within:outline-2 focus-within:outline-accent`}>
          {t.settings.startImagePick}
          <input
            type="file"
            accept="image/*"
            aria-label={`${title}: ${t.settings.startImagePick}`}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onChoose({ kind: 'new', file, preview: URL.createObjectURL(file) })
            }}
          />
        </label>
        <button
          type="button"
          disabled={!preview}
          onClick={() => onChoose({ kind: savedSrc ? 'default' : 'keep' })}
          className={`${buttonClass('ghost')} disabled:opacity-50`}
        >
          {t.settings.startImageReset}
        </button>
      </div>
    </div>
  )
}
