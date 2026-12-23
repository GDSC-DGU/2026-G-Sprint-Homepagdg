import { describe, expect, it } from 'vitest'
import type { FileRef } from '../data/common/types'
import { draftOf, emptyDraft, isDirty, needsPeriod, toCommunityInput, validateDraft, weekdayOf, withStart } from './writeForm'

const file: FileRef = { fileId: 'f1', url: 'blob:x', name: '예시.pdf', type: 'application/pdf', size: 10 }

describe('소식 쓰기 폼 (P-ABD-03)', () => {
  it('분류를 안 고르면 분류 오류, 제목 · 내용 필수', () => {
    expect(Object.keys(validateDraft(emptyDraft())).sort()).toEqual(['category', 'content', 'title'])
  })

  it('세션 · 행사만 기간이 보이고 필수, 종료일은 시작일과 같거나 이후', () => {
    expect(needsPeriod('세션')).toBe(true)
    expect(needsPeriod('행사')).toBe(true)
    expect(needsPeriod('공지')).toBe(false)
    expect(needsPeriod(null)).toBe(false)
    const base = { ...emptyDraft(), category: '행사' as const, title: '예시 행사', content: '예시' }
    expect(Object.keys(validateDraft(base)).sort()).toEqual(['endDate', 'startDate'])
    expect(validateDraft({ ...base, startDate: '2026-11-10', endDate: '2026-11-09' })).toEqual({ endDate: '종료일은 시작일이나 그 뒤로 선택해 주세요.' })
    expect(validateDraft({ ...base, startDate: '2026-11-10', endDate: '2026-11-10' })).toEqual({})
  })

  it('요청 모양: 앞뒤 공백을 지우고, 다른 분류로 바꾸면 적어 둔 기간은 보내지 않는다, 첨부는 id 만', () => {
    const d = { ...emptyDraft(), category: '공지' as const, title: '  예시 공지 ', content: ' 내용 ', startDate: '2026-11-10', endDate: '2026-11-11', attachments: [file] }
    expect(toCommunityInput(d)).toEqual({ category: '공지', title: '예시 공지', startDate: null, endDate: null, content: '내용', attachmentIds: ['f1'] })
    expect(toCommunityInput({ ...d, category: '세션' })).toMatchObject({ startDate: '2026-11-10', endDate: '2026-11-11' })
  })

  it('무언가 썼는지 ([취소] 확인). 수정이면 저장된 값과 비교', () => {
    expect(isDirty(emptyDraft())).toBe(false)
    expect(isDirty({ ...emptyDraft(), title: ' ' })).toBe(false)
    expect(isDirty({ ...emptyDraft(), category: '기타' })).toBe(true)
    expect(isDirty({ ...emptyDraft(), attachments: [file] })).toBe(true)
    const saved = draftOf({ id: 'cp-1', category: '세션', title: '예시 세션', content: '내용', startDate: '2026-11-10', endDate: '2026-11-10', attachments: [file], posted: null, edited: null })
    expect(saved).toEqual({ category: '세션', title: '예시 세션', content: '내용', startDate: '2026-11-10', endDate: '2026-11-10', attachments: [file] })
    expect(isDirty(saved, saved)).toBe(false)
    expect(isDirty({ ...saved, title: '예시 세션 ' }, saved)).toBe(false)
    expect(isDirty({ ...saved, endDate: '2026-11-11' }, saved)).toBe(true)
    expect(isDirty({ ...saved, attachments: [] }, saved)).toBe(true)
  })

  it('시작일을 고르면 빈 종료일도 같은 날. 고른 종료일은 그대로', () => {
    expect(withStart(emptyDraft(), '2026-12-08')).toMatchObject({ startDate: '2026-12-08', endDate: '2026-12-08' })
    expect(withStart({ ...emptyDraft(), endDate: '2026-12-10' }, '2026-12-08').endDate).toBe('2026-12-10')
  })

  it('요일', () => {
    expect(weekdayOf('2026-12-08')).toBe('화요일')
    expect(weekdayOf('')).toBe('')
  })
})
