import { describe, expect, it } from 'vitest'
import type { Review } from '../data/contents/types'
import { draftFromReview, emptyReviewDraft, reviewChanged, toReviewCreate, toReviewPatch, validateReviewForm, type ReviewDraft } from './reviewForm'

const draft = (extra: Partial<ReviewDraft> = {}): ReviewDraft => ({ photo: null, cohort: '4', name: '예시 멤버', part: 'Frontend', content: '예시 후기', isPublic: true, ...extra })
const review: Review = { reviewId: 'r1', cohort: 2, name: '예시 멤버', part: 'Backend', content: '예시 후기입니다.', photoUrl: 'blob:example/1', isPublic: true }
const png = new File(['png'], 'photo.png', { type: 'image/png' })

describe('후기 추가 · 수정 (P-ACT-02, API-OPS-006 · 007)', () => {
  it('기수 · 이름 · 파트 · 후기 필수, 사진은 선택. 새 후기는 비공개로 시작', () => {
    expect(validateReviewForm(draft())).toEqual({})
    expect(Object.keys(validateReviewForm(emptyReviewDraft())).sort()).toEqual(['cohort', 'content', 'name', 'part'])
    expect(emptyReviewDraft().isPublic).toBe(false)
  })
  it('후기는 200자까지', () => {
    expect(validateReviewForm(draft({ content: '가'.repeat(200) }))).toEqual({})
    expect(validateReviewForm(draft({ content: '가'.repeat(201) })).content).toBe('후기를 200자 이내로 입력해 주세요.')
  })
  it('등록: 숫자 기수 · 앞뒤 공백 정리, 고른 사진만 보낸다', () => {
    expect(toReviewCreate(draft({ name: ' 예시 멤버 ' }))).toEqual({ cohort: 4, name: '예시 멤버', part: 'Frontend', content: '예시 후기', isPublic: true })
    expect(toReviewCreate(draft({ photo: { url: 'blob:x', file: png } })).photo).toBe(png)
  })
  it('수정: 바뀐 칸만, 사진은 교체 photo · 빼기 removePhoto, 안 바뀌면 null', () => {
    const d = draftFromReview(review)
    expect(toReviewPatch(review, d)).toBeNull()
    expect(toReviewPatch(review, { ...d, cohort: '3', isPublic: false })).toEqual({ cohort: 3, isPublic: false })
    expect(toReviewPatch(review, { ...d, photo: null })).toEqual({ removePhoto: true })
    expect(toReviewPatch(review, { ...d, photo: { url: 'blob:y', file: png } })).toEqual({ photo: png })
    expect(toReviewPatch({ ...review, photoUrl: null }, { ...d, photo: null })).toBeNull()
  })
  it('바뀐 것이 있는지 (닫기 전에 묻기): 앞뒤 빈칸은 그대로로 본다', () => {
    const d = draftFromReview(review)
    expect(reviewChanged(d, draftFromReview(review))).toBe(false)
    expect(reviewChanged({ ...d, name: `${d.name} ` }, d)).toBe(false)
    expect(reviewChanged({ ...d, isPublic: false }, d)).toBe(true)
    expect(reviewChanged({ ...d, photo: null }, d)).toBe(true)
  })
})
