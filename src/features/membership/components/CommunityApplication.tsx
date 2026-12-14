'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { GrowingTextarea } from '@/components/ui/GrowingTextarea'
import { bottomBar, scrollArea } from '@/components/ui/Screen'
import { formatStamp } from '@/lib/format'
import { useDraft, writeDraft } from '@/lib/drafts'
import { t } from '@/lib/i18n'
import type { UploadedPhoto } from '@/features/profiles/photo'
import { saveApplicationAction, type ApplicationPatch } from '../actions'
import { REAL_NAMES, type ApplicationImage, type Requirements, type SavedApplication } from '../types'
import { ApplicationImageSlot, type PickedImage } from './ApplicationImageSlot'

const CameraCapture = dynamic(() => import('@/components/camera/CameraCapture').then((mod) => mod.CameraCapture), { ssr: false })

const field = 'w-full min-w-0 rounded-xl border border-line-strong bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent'

type Slot = 'image' | 'id'

const keep = (image: ApplicationImage | null): PickedImage | null => (image ? { ...image, file: null } : null)
const text = (value: string) => value.trim()

// A25, the community application (client feedback 261204). Four parts, each under the admin's text
// for it: 1 the message, 2 the camera photo (and the ID photo when asked for; no upload), 3 the real
// names, 4 "Create your profile". The button is active once the parts the community asks for are
// filled in; it saves them as a draft and opens the profile, whose "Save profile" sends the
// application when the profile is complete too. There is no Apply button. Once sent, the screen says
// "waiting for approval" and every part stays editable until an admin decides.
export function CommunityApplication({
  community,
  communityId,
  applicantId,
  texts,
  requires,
  keepImages,
  saved,
  missing,
  profileHref,
  chatHref,
}: {
  community: string
  communityId: string // where the images are uploaded
  applicantId: string
  texts: readonly [string, string, string, string] // the admin's texts above parts 1-4 ('' = none)
  requires: Requirements // with direct join, no images
  keepImages: boolean // the ID photo's hint: kept after approval, or deleted
  saved: SavedApplication | null // the draft or the sent application, as the database has it
  missing: string[] // the profile's required fields still empty (Status first), before sending
  profileHref: string
  chatHref: string | null // once the admin has written to you
}) {
  const router = useRouter()
  const sent = saved?.sent ?? false
  const [camera, setCamera] = useState<Slot | null>(null)
  const [message, setMessage] = useState(saved?.message ?? '')
  const [names, setNames] = useState<string[]>(() => Array.from({ length: REAL_NAMES }, (_, i) => saved?.realNames[i] ?? ''))
  const [image, setImage] = useState<PickedImage | null>(() => keep(saved?.image ?? null))
  const [idImage, setIdImage] = useState<PickedImage | null>(() => keep(saved?.idImage ?? null))
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  // What differs from the database: only these parts are saved.
  const savedNames = saved?.realNames ?? []
  const changed = {
    message: text(message) !== (saved?.message ?? ''),
    names: names.some((name, i) => text(name) !== (savedNames[i] ?? '')),
    image: Boolean(image?.file) || (!image && Boolean(saved?.image)),
    idImage: Boolean(idImage?.file) || (!idImage && Boolean(saved?.idImage)),
  }
  const dirty = changed.message || changed.names || changed.image || changed.idImage

  // The texts not saved yet survive leaving the app (client feedback 261212). Kept with the saved
  // application they started from: after a newer save they no longer apply and are dropped.
  const draftKey = `${applicantId}:application:${community}`
  const base = JSON.stringify([saved?.message ?? '', savedNames])
  useDraft(draftKey, { base, message, names }, {
    empty: !changed.message && !changed.names,
    restore: (kept) => {
      if (kept.base !== base) return writeDraft(draftKey, null)
      setMessage(kept.message)
      setNames(Array.from({ length: REAL_NAMES }, (_, i) => kept.names[i] ?? ''))
    },
  })
  // Every part the community asks for is there: "Create your profile" opens.
  const complete =
    (!requires.text || text(message) !== '') &&
    (!requires.image || image !== null) &&
    (!requires.identity || idImage !== null) &&
    (!requires.names || text(names[0] ?? '') !== '')

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    setNotice(null)
    set(value)
  }
  const setSlot = (slot: Slot) => edit(slot === 'image' ? setImage : setIdImage)

  // A new image in the private bucket (once: a refused save keeps the upload for the next try).
  async function upload(slot: Slot, picked: PickedImage | null): Promise<UploadedPhoto | null> {
    if (!picked?.file) return null
    if (picked.uploaded) return picked.uploaded
    // Loaded only now: the upload code and Supabase client stay out of the screen's first load.
    const { uploadPhoto } = await import('@/features/profiles/upload')
    const uploaded = await uploadPhoto('private', communityId, applicantId, picked.file, picked.verified)
    const set = slot === 'image' ? setImage : setIdImage
    set((current) => (current && current.file === picked.file ? { ...current, uploaded } : current))
    return uploaded
  }

  // Saves the changed parts; true when saved (or nothing to save).
  async function save(): Promise<boolean> {
    if (!dirty) return true
    const patch: ApplicationPatch = {}
    if (changed.message) patch.message = message
    if (changed.names) patch.realNames = names
    try {
      if (changed.image) patch.photo = await upload('image', image)
      if (changed.idImage) patch.idPhoto = await upload('id', idImage)
    } catch {
      setNotice({ error: true, text: t.apply.imageFailed })
      return false
    }
    const result = await saveApplicationAction(community, patch)
    if (result) {
      setNotice({ error: true, text: result.error })
      return false
    }
    // Saved: the images are the database's now (the fresh screen brings their signed addresses).
    setImage((current) => (current ? { ...current, file: null } : current))
    setIdImage((current) => (current ? { ...current, file: null } : current))
    return true
  }

  if (camera) {
    return (
      <CameraCapture
        onClose={() => setCamera(null)}
        onCapture={(src, file) => {
          setSlot(camera)({ src, verified: true, date: formatStamp(Date.now()), file })
          setCamera(null)
        }}
      />
    )
  }

  const note = (value: string) => (value ? <p className="text-[16px] leading-relaxed whitespace-pre-wrap text-ink-soft">{value}</p> : null)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        startTransition(async () => {
          if (await save()) setNotice({ error: false, text: t.apply.saved })
        })
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className={scrollArea}>
        <div className="mx-auto grid max-w-lg gap-5 px-4 py-6 sm:px-8">
          {sent ? (
            <div role="status" className="rounded-2xl border border-accent/40 bg-sunken p-4">
              <p className="text-[16px] font-bold">{t.apply.waiting}</p>
              <p className="mt-1 text-[15px] text-ink-soft">{t.apply.waitingBody}</p>
            </div>
          ) : null}

          {/* 1: the message */}
          {note(texts[0])}
          {requires.text ? (
            <label className="grid gap-1.5 text-[14px] font-semibold">
              {t.apply.text}
              <GrowingTextarea
                value={message}
                onChange={(event) => edit(setMessage)(event.target.value)}
                maxLength={4000}
                rows={4}
                className={`${field} min-h-28 py-2.5 leading-normal`}
              />
            </label>
          ) : null}

          {/* 2: the camera photo, and the ID photo when asked for */}
          {note(texts[1])}
          {requires.image ? (
            <ApplicationImageSlot
              title={t.apply.image}
              hint={t.apply.imageHintCamera}
              image={image}
              missing={false}
              onCamera={() => setCamera('image')}
              onClear={() => setSlot('image')(null)}
            />
          ) : null}
          {requires.identity ? (
            <ApplicationImageSlot
              title={t.apply.idPhoto}
              hint={keepImages ? t.apply.idPhotoHintKept : t.apply.idPhotoHint}
              image={idImage}
              missing={false}
              onCamera={() => setCamera('id')}
              onClear={() => setSlot('id')(null)}
            />
          ) : null}

          {/* 3: the real names */}
          {note(texts[2])}
          {requires.names ? (
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-1.5 text-[14px] font-semibold">{t.apply.names}</legend>
              {names.map((name, index) => (
                <input
                  key={index}
                  value={name}
                  maxLength={80}
                  autoComplete={index === 0 ? 'name' : 'off'}
                  aria-label={t.apply.name(index + 1)}
                  placeholder={index === 0 ? t.apply.name(1) : `${t.apply.name(index + 1)} (${t.apply.optional})`}
                  onChange={(event) => edit(setNames)(names.map((item, i) => (i === index ? event.target.value : item)))}
                  className={`${field} h-11`}
                />
              ))}
            </fieldset>
          ) : null}

          {/* 4: the profile */}
          {note(texts[3])}
          <div className="grid gap-1.5">
            <button
              type="button"
              disabled={!complete || pending}
              onClick={() =>
                startTransition(async () => {
                  if (await save()) router.push(profileHref)
                })
              }
              // Blue once the parts above are done, so it reads as the next step (client feedback 261212).
              className={`${buttonClass(complete ? 'primary' : 'secondary')} disabled:opacity-50`}
            >
              {!sent && missing.length ? t.apply.createProfile : t.apply.editProfile}
            </button>
            {complete ? null : <p className="text-center text-[14px] text-muted">{t.apply.partsFirst}</p>}
          </div>

          {notice ? (
            <p role={notice.error ? 'alert' : 'status'} className={`text-[15px] font-semibold ${notice.error ? 'text-danger' : 'text-ink-soft'}`}>
              {notice.text}
            </p>
          ) : null}
        </div>
      </div>
      {chatHref || dirty ? (
        <div className={bottomBar}>
          <div className="mx-auto grid max-w-lg gap-2">
            {chatHref ? (
              <Link href={chatHref} className={buttonClass('secondary')}>
                {t.apply.adminMessages}
              </Link>
            ) : null}
            {dirty ? (
              <button type="submit" disabled={pending} className={`${buttonClass('primary')} disabled:opacity-50`}>
                {pending ? t.apply.saving : t.apply.save}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </form>
  )
}
