import { voices } from '@/content/story'
import { exampleImage, seedTools, type SeedContext } from '../common/seedContext'
import type { Review, SiteContent } from './types'

/** seed 모양을 바꾸면 1 올린다 */
export const CONTENTS_SEED_VERSION = 4

/**
 * 홈페이지 콘텐츠 처음 데이터.
 * - 지난 기수 리뷰: content/story.ts voices 중 공개 동의가 기록된 것 (이름 · 파트 · 문장 · 기수 · 순서가 같다). 사진은 없다(기본 이미지)
 * - 홈 활동 사진 · 모집 포스터: 공개 사이트에 아직 그 자리가 없어 예시 그림. 프로토타입 보기에서는 화면에서 숨긴다 (ContentsPage)
 * - 지금 모집 회차: 예시 (다음 모집은 5기, content/recruiting.json). 실제는 API-RCT-006 목록의 맨 앞
 * 주인: 2단계 콘텐츠 담당.
 */
export function createContentsSeed(ctx: SeedContext): SiteContent {
  const { ago, by } = seedTools(ctx)
  const shown = voices.filter((v) => v.quote.trim() && v.name.trim() && v.consent?.date && v.consent.by && v.generation)
  const reviews: Review[] = shown.map((v) => ({ reviewId: `review-${v.id}`, cohort: v.generation!, name: v.name, part: v.part, content: v.quote, photoUrl: null, isPublic: true }))
  const rid = 'rct-example-5'

  return {
    images: [1, 2, 3, 4, 5].map((n) => ({ imageId: `img-example-${n}`, imageUrl: exampleImage(`예시 활동 사진 ${n}`), sortOrder: n })),
    reviews,
    recruitmentPoster: { recruitmentId: rid, imageUrl: exampleImage('예시 모집 포스터', { width: 1080, height: 1350 }) },
    lastModified: { images: by('A', ago({ days: 6, hours: 4 })), reviews: by('A', ago({ days: 3 })), recruitmentPoster: by('B', ago({ days: 12, hours: 1 })) },
    currentRecruitment: { rid, cohort: 5, title: '5기 멤버 모집' },
  }
}
