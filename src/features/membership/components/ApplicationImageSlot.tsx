'use client'

import { useRef } from 'react'
import { t } from '@/lib/i18n'
import { photoLabel, photoLabelClass } from '@/lib/photo-label'
import type { ResizedImage } from '@/lib/image'
import type { UploadedPhoto } from '@/features/profiles/photo'
import type { ApplicationImage } from '../types'

// The chosen image: a preview, the resized file to upload (null once it is saved), and the upload
// once done (a refused try keeps it, so the next try doesn't upload it again).
export type PickedImage = ApplicationImage & { file: ResizedImage | null; uploaded?: UploadedPhoto }

// One image of an application: the preview with its date ("Taken in app" from the camera) and
// "Change", or the camera button. Without onFile there is no upload: the community application takes
// camera photos only (client feedback 261204); a group application can still upload one.
export function ApplicationImageSlot({
  title,
  hint,
  image,
  missing,
  locked = false,
  onCamera,
  onFile,
  onClear,
}: {
  title: string
  hint: string
  image: PickedImage | null
  missing: boolean // asked for and still empty, after a refused try
  locked?: boolean // sent and no longer editable (a group application)
  onCamera: () => void
  onFile?: (file: Blob) => Promise<void>
  onClear: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <section className="grid gap-2">
      <h2 className="text-[14px] font-semibold">{title}</h2>
      {image ? (
        <figure>
          {/* A capture or upload as a data URL, or a signed URL once saved. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.src} alt={title} className="h-auto max-h-[70dvh] w-full rounded-2xl bg-sunken object-contain" />
          <figcaption className="mt-1 flex items-center justify-between gap-2 text-[13px]">
            <span className={photoLabelClass(image.verified)}>{photoLabel(image.verified, image.date)}</span>
            {locked ? null : (
              <button type="button" onClick={onClear} className="rounded-lg px-2 py-1 font-semibold text-accent hover:bg-hover">
                {t.apply.change}
              </button>
            )}
          </figcaption>
        </figure>
      ) : (
        <div className={`grid gap-3 rounded-2xl border-2 border-dashed p-4 ${missing ? 'border-danger' : 'border-line-strong'}`}>
          <p className="text-[14px] text-muted">{hint}</p>
          <div className={`grid gap-2 ${onFile ? 'grid-cols-2' : ''}`}>
            <button type="button" onClick={onCamera} className="grid min-h-14 content-center rounded-xl bg-accent px-2 py-2 text-center text-white hover:bg-accent-hover">
              <span className="text-[15px] font-semibold">{t.chats.camera}</span>
              <span className="text-[12px] leading-tight text-white/85">{t.chats.cameraTag}</span>
            </button>
            {onFile ? (
              <button type="button" onClick={() => fileRef.current?.click()} className="min-h-14 rounded-xl bg-soft px-2 text-[15px] font-semibold hover:bg-soft-hover">
                {t.chats.upload}
              </button>
            ) : null}
          </div>
        </div>
      )}
      {onFile ? (
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) await onFile(file)
          }}
        />
      ) : null}
    </section>
  )
}
