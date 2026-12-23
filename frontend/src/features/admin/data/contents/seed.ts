import { HOME_PHOTOS } from '@/content/home'
import { photoById, photoSrc } from '@/content/photos'
import { voices } from '@/content/story'
import { ADMIN_SAMPLE } from '../../sample'
import { exampleImage, seedTools, type SeedContext } from '../common/seedContext'
import type { Review, SiteContent } from './types'

/** seed 모양을 바꾸면 1 올린다 */
export const CONTENTS_SEED_VERSION = 6

/**
 * 홈페이지 콘텐츠 처음 데이터.
 * - 활동 후기: content/story.ts voices 중 공개 동의가 기록된 것 (이름 · 파트 · 문장 · 기수 · 순서가 같다). 사진은 없다(기본 이미지)
 * - 홈 사진: 공개 홈 첫 화면과 같은 사진 · 같은 순서 (content/home.ts HOME_PHOTOS). 예시 화면에서는 예시 그림
 * - 모집 포스터: 올린 것이 없어 비워 둔다. 예시 화면에서는 예시 회차(4기, rct_4)의 예시 그림
 * 주인: 2단계 콘텐츠 담당.
 */
export function createContentsSeed(ctx: SeedContext): SiteContent {
  const { ago, by } = seedTools(ctx)
  const shown = voices.filter((v) => v.quote.trim() && v.name.trim() && v.consent?.date && v.consent.by && v.generation)
  const reviews: Review[] = shown.map((v) => ({ reviewId: `review-${v.id}`, cohort: v.generation!, name: v.name, part: v.part, content: v.quote, photoUrl: null, isPublic: true }))
  const sample = ctx.sample ?? ADMIN_SAMPLE
  const shots = sample ? [1, 2, 3, 4, 5].map((n) => ({ imageId: `img-example-${n}`, imageUrl: exampleImage(`예시 홈 사진 ${n}`) })) : HOME_PHOTOS.flatMap(({ photo }) => {
    const p = photoById(photo)
    return p ? [{ imageId: `img-${p.id}`, imageUrl: photoSrc(p) }] : []
  })

  return {
    images: shots.map((x, i) => ({ ...x, sortOrder: i + 1 })),
    reviews,
    recruitmentPoster: sample ? { recruitmentId: 'rct_4', imageUrl: exampleImage('예시 모집 포스터', { width: 1080, height: 1350 }) } : null,
    lastModified: { images: by('A', ago({ days: 6, hours: 4 })), reviews: by('A', ago({ days: 3 })), recruitmentPoster: sample ? by('B', ago({ days: 12, hours: 1 })) : null },
  }
}
