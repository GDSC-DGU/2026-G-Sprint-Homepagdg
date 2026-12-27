import type { CSSProperties } from 'react'
import type { PhotoCrop } from '@/content/home'
import { photoById, photoCaption, photoSrc } from '@/content/photos'
import s from './cropPhoto.module.css'

/** 틀을 가득 채우는 활동 사진. 틀(position: relative · overflow: hidden)은 쓰는 쪽이 그린다 */
export function CropPhoto({ crop, eager = false, decorative = false }: { crop: PhotoCrop; eager?: boolean; decorative?: boolean }) {
  const p = photoById(crop.photo)
  if (!p) return null
  return (
    <img
      className={s.img}
      src={photoSrc(p)}
      alt={decorative ? '' : p.alt}
      width={p.width}
      height={p.height}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      style={{ '--pos': crop.pos, '--pos-phone': crop.posPhone ?? crop.pos, '--zoom': crop.zoom ?? 1, '--zoom-phone': crop.zoomPhone ?? crop.zoom ?? 1 } as CSSProperties}
    />
  )
}

/** 사진 위 작은 표시: 언제 어떤 자리인지 ('1기 웰컴 세션, 2023.9.15') */
export function PhotoCaption({ photo, side = 'left' }: { photo: string; side?: 'left' | 'right' }) {
  const p = photoById(photo)
  if (!p) return null
  return (
    <p className={s.caption} data-side={side}>
      {photoCaption(p)}
    </p>
  )
}
