import { validateCommunityPostInput } from '../data/boards/mockRepository'
import { PERIOD_CATEGORIES, type CommunityCategory, type CommunityPostInput, type PostRow } from '../data/boards/types'
import type { FileRef } from '../data/common/types'

/**
 * 소식 쓰기 폼 (P-ABD-03) 의 화면 밖 계산: 입력 → API 요청 모양 · 오류 · 기간.
 * 테스트: writeForm.test.ts
 */
export interface CommunityDraft {
  category: CommunityCategory | null
  title: string
  startDate: string
  endDate: string
  content: string
  attachments: FileRef[]
}

export const emptyDraft = (): CommunityDraft => ({ category: null, title: '', startDate: '', endDate: '', content: '', attachments: [] })

/** 세션 · 행사인지 (기간 입력이 보이고 필수) */
export const needsPeriod = (c: CommunityCategory | null): boolean => !!c && PERIOD_CATEGORIES.includes(c)

/** 수정 화면: 저장된 글(API-BRD-016)로 채운 칸 */
export const draftOf = (p: Pick<PostRow, 'category' | 'title' | 'startDate' | 'endDate' | 'content' | 'attachments'>): CommunityDraft => ({ category: p.category as CommunityCategory, title: p.title, startDate: p.startDate ?? '', endDate: p.endDate ?? '', content: p.content, attachments: p.attachments })

/** 처음(새 글이면 빈 칸, 수정이면 저장된 값)에서 무언가 바꿨는지 ([취소] · 탭 닫기 전에 물을지). 앞뒤 공백만 바꾼 것은 그대로로 본다 */
export function isDirty(d: CommunityDraft, initial: CommunityDraft = emptyDraft()): boolean {
  const key = (x: CommunityDraft) => JSON.stringify([x.category, x.title.trim(), x.startDate, x.endDate, x.content.trim(), x.attachments.map((f) => f.fileId)])
  return key(d) !== key(initial)
}

/** API-BRD-015 · 017 요청. 기간은 세션 · 행사만 보낸다 (다른 분류로 바꾸면 적어 둔 기간은 버린다) */
export function toCommunityInput(d: CommunityDraft): CommunityPostInput {
  const period = needsPeriod(d.category)
  return {
    category: d.category as CommunityCategory,
    title: d.title.trim(),
    startDate: period && d.startDate ? d.startDate : null,
    endDate: period && d.endDate ? d.endDate : null,
    content: d.content.trim(),
    attachmentIds: d.attachments.map((f) => f.fileId),
  }
}

/** 칸별 오류 (예시 저장소 · 서버와 같은 규칙). 분류를 안 골랐으면 분류 오류 */
export function validateDraft(d: CommunityDraft): Record<string, string> {
  const e = validateCommunityPostInput(toCommunityInput(d))
  if (!d.category) e.category = '분류를 선택해 주세요.'
  return e
}

/** 시작일을 고르면 비어 있는 종료일도 같은 날로 (하루 일정이 대부분) */
export const withStart = (d: CommunityDraft, startDate: string): CommunityDraft => ({ ...d, startDate, endDate: d.endDate || startDate })

/** '2026-12-08' → '화요일'. 비었으면 빈 글자 */
export const weekdayOf = (ymd: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${'일월화수목금토'[new Date(`${ymd}T00:00:00Z`).getUTCDay()]}요일` : '')
