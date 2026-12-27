import { beforeAll, describe, expect, it } from 'vitest'
import { createSessionStore } from '../auth/session'
import type { AdminRepoError } from '../common/errors'
import { setMockOptions } from '../common/mockContext'
import { createMockAdminRepositories } from '../repositories'
import { createAdminStore, memoryStorage } from '../store'
import { joinGuide, splitGuide } from './criteriaGuide'
import { applyStateOf, publishBlock, roundState, statusChangeBlock, validateCriteriaItems, validateQuestions, validateRecruitmentInput, validateRoundEdit, type RecruitmentInput, type RoundQuestion } from './rounds'

const NOW = Date.parse('2026-12-14T03:00:00Z')
beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))

async function signedIn(now = NOW) {
  const clock = { now }
  const storage = memoryStorage()
  const store = createAdminStore({ storage, now: () => clock.now })
  const repos = createMockAdminRepositories({ store, session: createSessionStore(storage), now: () => clock.now })
  await repos.auth.enter('user-admin-a')
  return { store, recruit: repos.recruit, clock }
}
const rejects = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('실패해야 합니다')
    },
    (e: AdminRepoError) => e,
  )
const input = (extra: Partial<RecruitmentInput> = {}): RecruitmentInput => ({
  cohort: 5,
  title: '5기 멤버 모집',
  applyStartAt: '2027-02-20T00:00:00+09:00',
  applyEndAt: '2027-03-05T23:59:59+09:00',
  tracks: ['FE', 'BE'],
  noticeMarkdown: '',
  ...extra,
})
const q = (id: string, extra: Partial<RoundQuestion> = {}): RoundQuestion => ({ questionId: id, type: 'LONG_TEXT', title: `질문 ${id}`, required: true, ...extra })

describe('모집 회차 규칙 (API-RCT-001 · 007 · 008)', () => {
  const base = { status: 'OPEN' as const, closedManually: false, applyStartAt: '2026-12-01T00:00:00+09:00', applyEndAt: '2026-12-20T23:59:59+09:00' }
  it('지원 가능 상태는 저장된 상태가 아니라 기간 · 수동 마감으로 계산', () => {
    expect(applyStateOf({ ...base, status: 'DRAFT' }, NOW)).toBe('NOT_PUBLISHED')
    expect(applyStateOf(base, NOW)).toBe('OPEN')
    expect(applyStateOf(base, Date.parse('2026-11-30T00:00:00Z'))).toBe('BEFORE_START')
    expect(applyStateOf(base, Date.parse('2026-12-21T00:00:00Z'))).toBe('ENDED')
    expect(applyStateOf({ ...base, status: 'CLOSED', closedManually: true }, NOW)).toBe('CLOSED_MANUALLY')
  })
  it('화면의 상태: 시작하기 전에 마감하면 마감이 아니라 예약 취소', () => {
    const of = (applyState: 'NOT_PUBLISHED' | 'BEFORE_START' | 'OPEN' | 'ENDED' | 'CLOSED_MANUALLY', now = NOW) => roundState({ status: applyState === 'NOT_PUBLISHED' ? 'DRAFT' : 'SCHEDULED', applyState, applyStartAt: base.applyStartAt }, now)
    expect(['NOT_PUBLISHED', 'BEFORE_START', 'OPEN', 'ENDED', 'CLOSED_MANUALLY'].map((x) => of(x as 'OPEN'))).toEqual(['DRAFT', 'RESERVED', 'OPEN', 'CLOSED', 'CLOSED'])
    expect(of('CLOSED_MANUALLY', Date.parse('2026-11-30T00:00:00Z'))).toBe('CANCELED')
  })
  it('입력 확인: 기수 · 제목 · 기간(마감 > 시작) · 파트 1개 이상', () => {
    expect(validateRecruitmentInput(input())).toEqual({})
    expect(Object.keys(validateRecruitmentInput(input({ cohort: 0, title: ' ', tracks: [], applyEndAt: '2027-02-19T00:00:00+09:00' }))).sort()).toEqual(['applyEndAt', 'cohort', 'title', 'tracks'])
    expect(validateRecruitmentInput({ title: '바꾼 제목' })).toEqual({})
    // 서버 목록(006)이 파트를 주지 않은 회차: 파트를 안 건드리면 묻지 않는다. 새 회차 · 파트를 아는 회차는 그대로 1개 이상
    expect(validateRoundEdit({ tracks: [] }, input({ tracks: [] }))).toEqual({})
    expect(Object.keys(validateRoundEdit({ tracks: ['FE'] }, input({ tracks: [] })))).toEqual(['tracks'])
    expect(Object.keys(validateRoundEdit(null, input({ tracks: [] })))).toEqual(['tracks'])
  })
  it('상태 변경 표: 게시 예약은 지원폼 게시 뒤, 마감은 예약 · 모집 중만, 재개는 수동 마감 + 마감 전', () => {
    const ctx = { formPublished: false, now: NOW }
    expect(statusChangeBlock({ ...base, status: 'DRAFT' }, 'SCHEDULED', ctx)).toBe('지원서를 먼저 게시해 주세요.')
    expect(statusChangeBlock({ ...base, status: 'DRAFT' }, 'SCHEDULED', { ...ctx, formPublished: true })).toBeNull()
    expect(statusChangeBlock(base, 'CLOSED', ctx)).toBeNull()
    expect(statusChangeBlock({ ...base, status: 'DRAFT' }, 'CLOSED', ctx)).not.toBeNull()
    expect(statusChangeBlock({ ...base, status: 'CLOSED', closedManually: true }, 'OPEN', ctx)).toBeNull()
    expect(statusChangeBlock({ ...base, status: 'CLOSED', closedManually: false }, 'OPEN', ctx)).not.toBeNull()
    const late = { ...ctx, now: Date.parse('2026-12-25T00:00:00Z') }
    expect(statusChangeBlock({ ...base, status: 'CLOSED', closedManually: true }, 'OPEN', late)).toMatch(/늘린 뒤/)
    expect(statusChangeBlock({ ...base, status: 'CLOSED', closedManually: true }, 'OPEN', { ...late, newEndAt: '2026-12-31T23:59:59+09:00' })).toBeNull()
  })
})

describe('지원폼 · 평가 기준 규칙 (API-RCT-010 · 011 · 013)', () => {
  it('문항: 선택형은 선택지 2개 이상, 최대 글자 수는 타입 상한 이하, 게시하려면 1개 이상', () => {
    expect(validateQuestions([q('a'), q('b', { type: 'SINGLE_CHOICE', options: ['예', '아니오'] })], { publish: true })).toEqual({})
    expect(validateQuestions([], { publish: true })).toHaveProperty('questions')
    expect(validateQuestions([], { publish: false })).toEqual({})
    const e = validateQuestions([q('a', { type: 'MULTI_CHOICE', options: ['하나'] }), q('b', { type: 'SHORT_TEXT', maxLength: 101 }), q('c', { title: '' })], { publish: false })
    expect(Object.keys(e).sort()).toEqual(['q.a.options', 'q.b.maxLength', 'q.c.title'])
  })
  it('평가 기준: 가중치 합 100 · 항목 20개 · 항목당 문항 10개 · 가이드 2000자 · 없는 문항 참조', () => {
    const item = (weight: number, questionIds = ['a']) => ({ name: '항목', weight, questionIds, guide: '높은 점수: … / 낮은 점수: …' })
    expect(validateCriteriaItems([item(60), item(40)], ['a'])).toEqual({})
    expect(validateCriteriaItems([item(60), item(30)], ['a']).total).toMatch(/100/)
    expect(validateCriteriaItems([item(100, ['x'])], ['a'])['items.0.questionIds']).toMatch(/삭제된 질문/)
    expect(validateCriteriaItems(Array.from({ length: 21 }, () => item(5)), ['a']).items).toMatch(/20개/)
    expect(validateCriteriaItems([{ ...item(100), guide: '가'.repeat(2001) }], ['a'])['items.0.guide']).toMatch(/2,000자/)
  })
  it('평가 가이드는 높은 점수와 낮은 점수 두 칸으로 나눴다가 다시 한 글로 잇는다', () => {
    expect(splitGuide('높은 점수: 역할이 드러남 / 낮은 점수: 결과만 있음')).toEqual({ high: '역할이 드러남', low: '결과만 있음' })
    const guide = { high: '첫 줄\n둘째 줄 / 셋째', low: '막연함' }
    expect(splitGuide(joinGuide(guide))).toEqual(guide)
    // 모양이 다르면 글을 잃지 않게 앞 칸에 모두
    expect(splitGuide('성실함을 봅니다.')).toEqual({ high: '성실함을 봅니다.', low: '' })
  })
  it('게시 조건: 평가 기준이 저장돼 있고, 기준의 문항이 모두 이 버전에 있어야', () => {
    const criteria = { version: 1, items: [{ itemId: 'i', name: '동기', questionIds: ['a'], guide: 'g', weight: 100 }], updated: null }
    expect(publishBlock({ version: 0, items: [], updated: null }, [q('a')])).toMatch(/평가 기준을 저장해야/)
    expect(publishBlock(criteria, [q('b')])).toMatch(/삭제한 질문/)
    expect(publishBlock(criteria, [q('a')])).toBeNull()
  })
})

describe('모집 회차 예시 저장소', () => {
  it('처음엔 4기 일반 멤버 모집 (실제 기간, 마감) 하나, 지원폼 v1 게시 · 평가 기준 v1', async () => {
    const { recruit } = await signedIn()
    const list = await recruit.listRecruitments()
    expect(list.items.map((r) => [r.rid, r.cohort, r.status, r.applyState])).toEqual([['rct_4', 4, 'CLOSED', 'ENDED']])
    expect(list.items[0]).toMatchObject({ applyStartAt: '2026-09-03T00:00:00+09:00', applyEndAt: '2026-09-10T23:59:59+09:00', tracks: ['FE', 'BE', 'AI', 'DESIGN'] })
    expect(await recruit.getRoundForm('rct_4')).toMatchObject({ version: 1, status: 'PUBLISHED', publishedVersion: 1 })
    expect((await recruit.getRoundCriteria('rct_4')).version).toBe(1)
  })

  it('회차 만들기 → 지원폼 저장(새 버전) → 기준 없이 게시는 409 → 기준 저장 → 게시 → 게시 예약 → 기간이 되면 모집 중 → 마감 · 재개', async () => {
    const { recruit, clock } = await signedIn()
    expect(await recruit.createRecruitment(input())).toEqual({ rid: 'rct_5', cohort: 5, status: 'DRAFT' })
    expect((await rejects(recruit.createRecruitment(input()))).code).toBe('CONFLICT')
    expect((await recruit.listRecruitments()).items.map((r) => r.rid)).toEqual(['rct_5', 'rct_4'])
    expect(await recruit.getRoundForm('rct_5')).toMatchObject({ version: 0, questions: [], publishedVersion: null })

    expect((await rejects(recruit.updateRecruitment('rct_5', { status: 'SCHEDULED' }))).message).toBe('지원서를 먼저 게시해 주세요.')
    const v1 = await recruit.saveRoundForm('rct_5', [q('motivation', { title: ' 지원 동기 ', maxLength: 500 }), q('pick', { type: 'SINGLE_CHOICE', options: ['예', '아니오'], maxLength: 10 })])
    expect(v1).toEqual({ version: 1, status: 'DRAFT' })
    const form = await recruit.getRoundForm('rct_5')
    expect(form.questions[0].title).toBe('지원 동기')
    expect(form.questions[1]).not.toHaveProperty('maxLength')
    expect((await rejects(recruit.publishRoundForm('rct_5', 1))).code).toBe('CONFLICT')
    expect((await rejects(recruit.publishRoundForm('rct_5', 9))).code).toBe('NOT_FOUND')

    expect((await rejects(recruit.saveRoundCriteria('rct_5', [{ itemId: 'i1', name: '동기', questionIds: ['motivation'], guide: '높은 점수 / 낮은 점수', weight: 90 }]))).code).toBe('VALIDATION')
    expect(await recruit.saveRoundCriteria('rct_5', [{ itemId: 'i1', name: '동기', questionIds: ['motivation'], guide: '높은 점수 / 낮은 점수', weight: 100 }])).toEqual({ version: 1, needsRescore: 0 })
    expect(await recruit.publishRoundForm('rct_5', 1)).toEqual({ publishedVersion: 1 })
    expect((await recruit.getRoundForm('rct_5')).status).toBe('PUBLISHED')
    const v2 = await recruit.saveRoundForm('rct_5', form.questions)
    expect(v2.version).toBe(2)
    expect(await recruit.getRoundForm('rct_5')).toMatchObject({ version: 2, status: 'DRAFT', publishedVersion: 1 })

    expect((await recruit.updateRecruitment('rct_5', { status: 'SCHEDULED' })).status).toBe('SCHEDULED')
    clock.now = Date.parse('2027-02-21T00:00:00Z')
    const open = (await recruit.listRecruitments()).items[0]
    expect([open.status, open.applyState]).toEqual(['OPEN', 'OPEN'])
    const closed = await recruit.updateRecruitment('rct_5', { status: 'CLOSED' })
    expect([closed.status, closed.applyState]).toEqual(['CLOSED', 'CLOSED_MANUALLY'])
    const reopened = await recruit.updateRecruitment('rct_5', { status: 'OPEN' })
    expect([reopened.status, reopened.applyState]).toEqual(['OPEN', 'OPEN'])
    clock.now = Date.parse('2027-03-06T00:00:00Z')
    expect((await recruit.listRecruitments()).items[0].applyState).toBe('ENDED')
  })

  it('기수를 바꾸면 rid 도 바뀐다 (같은 기수가 있으면 409)', async () => {
    const { recruit } = await signedIn()
    await recruit.createRecruitment(input())
    expect((await recruit.updateRecruitment('rct_5', { cohort: 6, title: '6기 멤버 모집' })).rid).toBe('rct_6')
    expect((await rejects(recruit.updateRecruitment('rct_6', { cohort: 4 }))).code).toBe('CONFLICT')
    expect((await rejects(recruit.getRoundForm('rct_5'))).code).toBe('NOT_FOUND')
    expect((await rejects(recruit.updateRecruitment('rct_6', { applyEndAt: '2027-01-01T00:00:00+09:00' }))).fields).toHaveProperty('applyEndAt')
  })
})
