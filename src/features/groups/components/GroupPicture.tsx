'use client'

import dynamic from 'next/dynamic'
import { useRef, useState, useTransition } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { resizeImage, type ResizedImage } from '@/lib/image'
import { t } from '@/lib/i18n'
import { createClient } from '@/lib/supabase/browser'
import { setGroupIconAction } from '../actions'

const CameraCapture = dynamic(() => import('@/components/camera/CameraCapture').then((mod) => mod.CameraCapture), { ssr: false })

// The group's picture is small everywhere it shows (the chat list, Info): one 512 px file.
const GROUP_ICON_PX = 512

// "Edit group" picture (client feedback 261208). Saved as soon as it is picked: the phone resizes
// it, uploads it to {community}/groups/{group}/, and set_group_icon puts it on the group.
export function GroupPicture({ community, communityId, groupId, name, icon }: { community: string; communityId: string; groupId: string; name: string; icon: string | null }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState(false)
  const [camera, setCamera] = useState(false)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function save(source: Blob | ResizedImage) {
    setCamera(false)
    setMenu(false)
    setError('')
    startTransition(async () => {
      try {
        const image = await resizeImage(source instanceof Blob ? source : source.blob, GROUP_ICON_PX)
        const ext = image.blob.type === 'image/webp' ? 'webp' : 'jpg'
        const path = `${communityId}/groups/${groupId}/${crypto.randomUUID()}.${ext}`
        const uploaded = await createClient().storage.from('profile').upload(path, image.blob, { cacheControl: '31536000', contentType: image.blob.type, upsert: false })
        if (uploaded.error) throw uploaded.error
        const result = await setGroupIconAction(community, groupId, path)
        if (result) setError(result.error)
      } catch {
        setError(t.groups.pictureFailed)
      }
    })
  }

  function remove() {
    setMenu(false)
    setError('')
    startTransition(async () => {
      const result = await setGroupIconAction(community, groupId, null)
      if (result) setError(result.error)
    })
  }

  if (camera) return <CameraCapture onClose={() => setCamera(false)} onCapture={(_, image) => save(image)} />

  return (
    <div className="col-span-full flex items-center gap-4">
      <Avatar name={name} seed={groupId} shape="square" size="lg" src={icon} />
      <div className="grid gap-1">
        <button type="button" disabled={pending} onClick={() => setMenu(true)} className="justify-self-start rounded-xl bg-soft px-4 py-2.5 text-[16px] font-semibold hover:bg-soft-hover disabled:opacity-40">
          {pending ? t.groups.saving : icon ? t.groups.changePicture : t.groups.addPicture}
        </button>
        {error ? (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        ) : null}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) save(file)
        }}
      />
      {menu ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" role="dialog" aria-modal="true" aria-label={t.groups.picture} onClick={() => setMenu(false)}>
          <div className="w-full max-w-md rounded-t-3xl bg-canvas p-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:mb-6 sm:rounded-3xl" onClick={(event) => event.stopPropagation()}>
            <p className="px-4 pt-2 pb-1 text-[14px] font-semibold text-muted">{t.groups.picture}</p>
            <div className="grid grid-cols-2 gap-2 px-2 py-2">
              <button type="button" onClick={() => setCamera(true)} className="min-h-16 rounded-xl bg-accent px-3 text-[17px] font-semibold text-white hover:bg-accent-hover">
                {t.chats.camera}
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} className="min-h-16 rounded-xl bg-soft px-3 text-[17px] font-semibold hover:bg-soft-hover">
                {t.chats.upload}
              </button>
            </div>
            {icon ? (
              <button type="button" onClick={remove} className="block w-full rounded-xl px-4 py-3 text-left text-[17px] font-semibold text-danger hover:bg-hover">
                {t.groups.removePicture}
              </button>
            ) : null}
            <button type="button" onClick={() => setMenu(false)} className="mt-2 w-full rounded-xl bg-rail px-4 py-3 text-[16px] font-semibold text-ink hover:bg-soft-hover">
              {t.chats.cancel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
