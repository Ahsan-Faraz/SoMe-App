'use client'

import dynamic from 'next/dynamic'
import { useRef, useState } from 'react'
import { AlbumPhotos, type PickedPhoto } from '@/features/albums/components/AlbumPhotos'
import { formatStamp } from '@/lib/format'
import { t } from '@/lib/i18n'
import { blobDataUrl, resizeImage } from '@/lib/image'
import { IMAGE_FULL_PX } from '@/lib/limits'

const CameraCapture = dynamic(() => import('@/components/camera/CameraCapture').then((mod) => mod.CameraCapture), { ssr: false })

export function PictureSheet({
  communityId,
  onClose,
  onPick,
  onFailed,
}: {
  communityId: string
  onClose: () => void
  onPick: (shot: PickedPhoto) => void
  onFailed: () => void // a picked picture could not be opened
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [camera, setCamera] = useState(false)
  const [picking, setPicking] = useState(false)

  if (camera) {
    return <CameraCapture onClose={() => setCamera(false)} onCapture={(src, image) => onPick({ src, verified: true, date: formatStamp(Date.now()), blob: image.blob })} />
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 lg:items-stretch lg:justify-end" role="dialog" aria-modal="true" aria-label={t.chats.addPicture} onClick={onClose}>
      <div className="max-h-[80dvh] w-full overflow-y-auto rounded-t-3xl bg-canvas pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl lg:h-full lg:max-w-md lg:rounded-none lg:pb-6" onClick={(event) => event.stopPropagation()}>
        <span className="mx-auto mt-2 block h-1 w-10 rounded-full bg-line-strong lg:hidden" />
        {picking ? (
          <AlbumPhotos communityId={communityId} onPick={onPick} />
        ) : (
          <div className="grid grid-cols-2 gap-2 px-4 pt-4 pb-2">
            <button type="button" onClick={() => setCamera(true)} className="grid min-h-16 content-center rounded-xl bg-accent px-3 py-2 text-center text-white hover:bg-accent-hover">
              <span className="text-[17px] font-semibold">{t.chats.camera}</span>
              <span className="text-[13px] leading-tight text-white/85">{t.chats.cameraTag}</span>
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className="min-h-16 rounded-xl bg-soft px-3 text-[17px] font-semibold hover:bg-soft-hover">
              {t.chats.upload}
            </button>
            <button type="button" onClick={() => setPicking(true)} className="col-span-2 min-h-14 rounded-xl bg-soft px-3 text-[17px] font-semibold hover:bg-soft-hover">
              {t.chats.fromAlbum}
            </button>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = '' // the same picture can be picked again
            if (!file) return
            // A picture the phone can't open said so (it was dropped without a word, 261218).
            try {
              const { blob } = await resizeImage(file, IMAGE_FULL_PX)
              onPick({ src: await blobDataUrl(blob), verified: false, date: formatStamp(Date.now()), blob })
            } catch {
              onFailed()
            }
          }}
        />
      </div>
    </div>
  )
}
