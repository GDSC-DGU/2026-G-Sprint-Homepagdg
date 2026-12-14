import { validateReviewFields } from '../data/contents/mockRepository'
import type { Review, ReviewCreate, ReviewPatch } from '../data/contents/types'

/**
 * 리뷰 팝업(P-ACT-02) 입력 칸. 사진은 저장할 때 함께 보낸다 (API-OPS-006 · 007 multipart):
 * 새로 고른 사진은 file 과 미리보기 주소, 원래 있던 사진은 주소만 든다.
 * 테스트: reviewForm.test.ts
 */
export interface ReviewDraft {
  photo: { url: string; file: File | null } | null
  /** select 값 ('' = 고르지 않음) */
  cohort: string
  name: string
  part: string
  content: string
  isPublic: boolean
}

/** 새 리뷰: 공개가 기본값 (API-OPS-006 isPublic 기본 true) */
export const emptyReviewDraft = (): ReviewDraft => ({ photo: null, cohort: '', name: '', part: '', content: '', isPublic: true })

export const draftFromReview = (r: Review): ReviewDraft => ({ photo: r.photoUrl ? { url: r.photoUrl, file: null } : null, cohort: String(r.cohort), name: r.name, part: r.part, content: r.content, isPublic: r.isPublic })

const cohortOf = (v: string) => (v ? Number(v) : NaN)

/** 칸별 오류 (예시 저장소 · 서버와 같은 규칙) */
export function validateReviewForm(d: ReviewDraft): Record<string, string> {
  return validateReviewFields({ cohort: cohortOf(d.cohort), name: d.name, part: d.part, content: d.content })
}

/** 등록 요청 (API-OPS-006) */
export function toReviewCreate(d: ReviewDraft): ReviewCreate {
  return { cohort: cohortOf(d.cohort), name: d.name.trim(), part: d.part.trim(), content: d.content.trim(), isPublic: d.isPublic, ...(d.photo?.file && { photo: d.photo.file }) }
}

/**
 * 수정 요청 (API-OPS-007): 바뀐 칸만. 사진은 새로 고르면 photo, 원래 있던 사진을 빼면 removePhoto.
 * 바뀐 것이 없으면 null (요청하지 않는다).
 */
export function toReviewPatch(r: Review, d: ReviewDraft): ReviewPatch | null {
  const p: ReviewPatch = {}
  const cohort = cohortOf(d.cohort)
  if (cohort !== r.cohort) p.cohort = cohort
  if (d.name.trim() !== r.name) p.name = d.name.trim()
  if (d.part.trim() !== r.part) p.part = d.part.trim()
  if (d.content.trim() !== r.content) p.content = d.content.trim()
  if (d.isPublic !== r.isPublic) p.isPublic = d.isPublic
  if (d.photo?.file) p.photo = d.photo.file
  else if (!d.photo && r.photoUrl) p.removePhoto = true
  return Object.keys(p).length ? p : null
}

/** 홈 공개 · 비공개 수 ('공개 4 · 비공개 2') */
export function publicSummary(list: readonly { isPublic: boolean }[]): string {
  const on = list.filter((r) => r.isPublic).length
  return `공개 ${on} · 비공개 ${list.length - on}`
}
