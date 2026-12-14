'use client'

import dynamic from 'next/dynamic'
import { useState, useTransition, type FormEvent } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { GrowingTextarea } from '@/components/ui/GrowingTextarea'
import { bottomBar, scrollArea } from '@/components/ui/Screen'
import { formatStamp } from '@/lib/format'
import { useDraft, writeDraft } from '@/lib/drafts'
import { t } from '@/lib/i18n'
import { blobDataUrl, resizeImage } from '@/lib/image'
import { IMAGE_FULL_PX } from '@/lib/limits'
import type { UploadedPhoto } from '@/features/profiles/photo'
import { applyToGroupAction } from '../actions'
import { REAL_NAMES, type Scope } from '../types'
import { ApplicationImageSlot, type PickedImage } from './ApplicationImageSlot'

const CameraCapture = dynamic(() => import('@/components/camera/CameraCapture').then((mod) => mod.CameraCapture), { ssr: false })

const field = 'w-full min-w-0 rounded-xl border bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent'
// One border colour at a time (two in one class list: the stylesheet's order decides, not ours).
const edge = (missing: boolean) => (missing ? 'border-danger' : 'border-line-strong')

// A24: apply to a group that is not "direct join". Image, text and names show only when the group
// asks for them. Apply saves it in the database (the image goes to the private bucket first) and adds
// it to the group admin's queue; `applied` comes from the server and dims the button. The community
// application (A25) is CommunityApplication.
export function ApplicationForm({
  community,
  communityId,
  scope,
  applicantId,
  applied = false,
}: {
  community: string
  communityId: string // where the image is uploaded
  scope: Pick<Scope, 'id' | 'applicationText' | 'requires'> // id: the group's chat id
  applicantId: string
  applied?: boolean // an open application to this group
}) {
  const [camera, setCamera] = useState(false)
  const [image, setImage] = useState<PickedImage | null>(null)
  const [message, setMessage] = useState('')
  const [names, setNames] = useState<string[]>(() => Array.from({ length: REAL_NAMES }, () => ''))
  const [error, setError] = useState('')
  // Set by a refused Apply: the asked-for parts still empty are named in the error and marked.
  const [checked, setChecked] = useState(false)
  const [pending, startTransition] = useTransition()
  const { requires } = scope
  const empty = {
    image: requires.image && !image,
    text: requires.text && !message.trim(),
    names: requires.names && !names[0]?.trim(),
  }
  const marked = (part: keyof typeof empty) => checked && empty[part]

  // The texts survive leaving the app until the application is sent (client feedback 261212).
  const draftKey = `${applicantId}:group-application:${scope.id}`
  useDraft(draftKey, { message, names }, {
    empty: applied || (!message.trim() && names.every((name) => !name.trim())),
    restore: (kept) => {
      setMessage(kept.message)
      setNames(Array.from({ length: REAL_NAMES }, (_, i) => kept.names[i] ?? ''))
    },
  })

  async function pick(file: Blob) {
    const resized = await resizeImage(file, IMAGE_FULL_PX)
    setImage({ src: await blobDataUrl(resized.blob), verified: false, date: formatStamp(Date.now()), file: resized })
  }

  // The picked image in the private bucket (once: a refused try keeps the upload for the next).
  async function upload(picked: PickedImage | null): Promise<UploadedPhoto | null> {
    if (!picked?.file || picked.uploaded) return picked?.uploaded ?? null
    // Loaded only now: the upload code and Supabase client stay out of the form's first load.
    const { uploadPhoto } = await import('@/features/profiles/upload')
    const uploaded = await uploadPhoto('private', communityId, applicantId, picked.file, picked.verified)
    setImage((current) => (current && current.file === picked.file ? { ...current, uploaded } : current))
    return uploaded
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (applied || pending) return
    const parts = [empty.image && t.apply.image, empty.text && t.apply.text, empty.names && t.apply.name(1)].filter((part): part is string => Boolean(part))
    if (parts.length) {
      setChecked(true)
      setError(t.apply.missingParts(parts))
      return
    }
    setChecked(false)
    setError('')
    startTransition(async () => {
      let photo: UploadedPhoto | null
      try {
        photo = await upload(image)
      } catch {
        setError(t.apply.imageFailed)
        return
      }
      const result = await applyToGroupAction(community, scope.id, { photo, idPhoto: null, message, realNames: names })
      if (result) setError(result.error)
      else writeDraft(draftKey, null)
    })
  }

  if (camera) {
    return (
      <CameraCapture
        onClose={() => setCamera(false)}
        onCapture={(src, file) => {
          setImage({ src, verified: true, date: formatStamp(Date.now()), file })
          setCamera(false)
        }}
      />
    )
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className={scrollArea}>
        <fieldset disabled={applied} className="mx-auto grid max-w-lg gap-5 px-4 py-6 sm:px-8">
          {scope.applicationText ? <p className="text-[16px] leading-relaxed whitespace-pre-wrap text-ink-soft">{scope.applicationText}</p> : null}

          {requires.image ? (
            <ApplicationImageSlot
              title={t.apply.image}
              hint={t.apply.imageHint}
              image={image}
              missing={marked('image')}
              locked={applied}
              onCamera={() => setCamera(true)}
              onFile={pick}
              onClear={() => setImage(null)}
            />
          ) : null}

          {requires.text ? (
            <label className="grid gap-1.5 text-[14px] font-semibold">
              {t.apply.text}
              <GrowingTextarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                rows={4}
                aria-invalid={marked('text') || undefined}
                className={`${field} ${edge(marked('text'))} min-h-28 py-2.5 leading-normal`}
              />
            </label>
          ) : null}

          {requires.names ? (
            <fieldset className="grid gap-2 sm:grid-cols-2">
              <legend className="mb-1.5 text-[14px] font-semibold">{t.apply.names}</legend>
              {names.map((name, index) => (
                <input
                  key={index}
                  value={name}
                  required={index === 0}
                  aria-invalid={(index === 0 && marked('names')) || undefined}
                  autoComplete={index === 0 ? 'name' : 'off'}
                  aria-label={t.apply.name(index + 1)}
                  placeholder={index === 0 ? t.apply.name(1) : `${t.apply.name(index + 1)} (${t.apply.optional})`}
                  onChange={(event) => setNames((current) => current.map((item, i) => (i === index ? event.target.value : item)))}
                  className={`${field} ${edge(index === 0 && marked('names'))} h-11`}
                />
              ))}
            </fieldset>
          ) : null}

          {error ? (
            <p role="alert" className="text-[15px] font-semibold text-danger">
              {error}
            </p>
          ) : null}
        </fieldset>
      </div>
      <div className={bottomBar}>
        <div className="mx-auto grid max-w-lg gap-2">
          <button type="submit" disabled={applied || pending} className={`${buttonClass('primary')} disabled:opacity-50`}>
            {applied ? t.apply.applied : pending ? t.apply.sending : t.apply.submit}
          </button>
        </div>
      </div>
    </form>
  )
}
