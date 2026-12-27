import type { EventPhoto } from '@/domain/types'
import { PHOTOS } from '.'

/** 사진 고르기 · 주소 · 사진 위에 적는 말 (photos.json 의 공개 동의가 있는 사진만) */
export const photoById = (id: string): EventPhoto | undefined => PHOTOS.find((p) => p.id === id)

export const photoSrc = (p: Pick<EventPhoto, 'src'>): string => (p.src.startsWith('https://') ? p.src : `${import.meta.env.BASE_URL}${p.src}`)

/** '1기 웰컴 세션, 2023.9.15'. 행사 이름 앞의 '2차', '2학기' 같은 말은 뺀다 */
export function photoCaption(p: Pick<EventPhoto, 'event' | 'date' | 'generation'>): string {
  const event = p.event.replace(/^\d+(기|차|학기)\s+/, '')
  const [y, m, d] = p.date.split('-').map(Number)
  return `${p.generation ? `${p.generation}기 ` : ''}${event}, ${y}.${m}.${d}`
}
