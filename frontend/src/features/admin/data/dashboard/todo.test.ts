import { describe, expect, it } from 'vitest'
import { AdminRepoError } from '../common/errors'
import type { RecruitRepository } from '../recruit/repository'
import type { Recruitment, RoundCriteria, RoundForm } from '../recruit/rounds'
import type { UsersRepository } from '../users/repository'
import type { StageSnapshot } from '../recruit/progress'
import { linkTodo, loadTodos, prepareTodo, reviewTodos } from './todo'

const NOW = Date.parse('2027-02-20T12:00:00+09:00')
const round = (x: Partial<Recruitment> = {}): Recruitment => ({
  rid: 'rct_5',
  cohort: 5,
  title: '5기 모집',
  status: 'DRAFT',
  applyState: 'NOT_PUBLISHED',
  applyStartAt: '2027-02-24T14:00:00+09:00',
  applyEndAt: '2027-03-05T23:59:59+09:00',
  tracks: ['FE'],
  noticeMarkdown: '',
  applicationCount: 0,
  closedManually: false,
  created: null,
  updated: null,
  ...x,
})
const form = (x: Partial<RoundForm> = {}): RoundForm => ({ version: 1, status: 'PUBLISHED', publishedVersion: 1, questions: [{ questionId: 'q1', type: 'LONG_TEXT', title: '지원 동기', required: true }], updatedBy: null, updatedAt: null, ...x })
const criteria = (x: Partial<RoundCriteria> = {}): RoundCriteria => ({ version: 1, items: [{ itemId: 'c1', name: '동기', questionIds: ['q1'], guide: '-', weight: 100 }], updated: null, ...x })

describe('지금 할 일: 모집 준비', () => {
  const titleOf = (r: Recruitment, f: RoundForm, c: RoundCriteria) => prepareTodo(r, f, c, NOW)?.title

  it('질문 → 평가 기준 → 게시 → 예약 순서로 하나씩', () => {
    expect(titleOf(round(), form({ version: 0, questions: [], status: 'DRAFT', publishedVersion: null }), criteria({ version: 0, items: [] }))).toBe('5기 지원서 질문을 작성해 주세요')
    expect(titleOf(round(), form({ status: 'DRAFT', publishedVersion: null }), criteria({ version: 0, items: [] }))).toBe('5기 평가 기준을 정해 주세요')
    expect(titleOf(round(), form({ status: 'DRAFT', publishedVersion: null }), criteria({ items: [{ itemId: 'c1', name: '동기', questionIds: ['없음'], guide: '-', weight: 100 }] }))).toBe('5기 평가 기준을 수정해 주세요')
    expect(titleOf(round(), form({ status: 'DRAFT', publishedVersion: null }), criteria())).toBe('5기 지원서를 게시해 주세요')
    expect(prepareTodo(round(), form(), criteria(), NOW)).toMatchObject({ title: '5기 모집을 예약해 주세요', detail: '예약하면 2월\u00a024일(수) 14:00에 자동으로 시작됩니다.', to: '/admin/recruit/rounds?rid=rct_5' })
    expect(prepareTodo(round({ status: 'SCHEDULED', applyState: 'BEFORE_START' }), form(), criteria(), NOW)).toBeNull()
  })

  it('게시한 뒤 고친 질문은 다시 게시하라고 알린다 (모집 전 · 모집 중 문장이 다르다)', () => {
    const edited = form({ version: 2, status: 'DRAFT' })
    expect(prepareTodo(round({ status: 'SCHEDULED', applyState: 'BEFORE_START' }), edited, criteria(), NOW)?.detail).toBe('게시하지 않으면 전에 게시한 질문으로 모집이 시작됩니다. 모집 시작까지 4일 남았습니다.')
    expect(prepareTodo(round({ status: 'OPEN', applyState: 'OPEN' }), edited, criteria(), NOW)?.detail).toBe('지원자에게는 전에 게시한 질문이 표시되고 있습니다.')
  })

  it('예약하지 않은 채 날짜가 지나면', () => {
    expect(prepareTodo(round({ applyStartAt: '2027-02-19T14:00:00+09:00' }), form(), criteria(), NOW)?.detail).toBe('시작 시각이 지나서 예약하면 바로 시작됩니다.')
    expect(prepareTodo(round({ applyStartAt: '2027-01-10T14:00:00+09:00', applyEndAt: '2027-01-20T23:59:59+09:00' }), form(), criteria(), NOW)?.title).toBe('5기 모집 기간을 다시 정해 주세요')
  })
})

type Row = StageSnapshot['rows'][number]
const row = (x: Partial<Row> = {}): Row => ({ aid: 'a1', name: '예시', maskedStudentId: '2026****01', major: '-', track: 'FE', submittedAt: '2027-02-10T10:00:00+09:00', aiScore: null, scoringStatus: 'DONE', stage: 'DOCUMENT', result: 'PASS', resultFixed: false, interviewAt: '2027-02-18T14:00:00+09:00', mailStatus: 'SENT', ...x })
const stage = (rows: Row[], locked = false): StageSnapshot => {
  const n = (r: Row['result']) => rows.filter((x) => x.result === r).length
  return { rows, locked, lockedAt: null, lockedBy: null, summary: { total: rows.length, pass: n('PASS'), fail: n('FAIL'), pending: n('PENDING') } }
}

describe('지금 할 일: 심사', () => {
  const r = { rid: 'rct_5', cohort: 5 }
  const titles = (doc: StageSnapshot, interview: StageSnapshot) => reviewTodos(r, doc, interview, NOW).map((x) => x.title)
  const none = stage([])

  it('서류 결과 → 확정 → 면접 일정 → 서류 메일', () => {
    expect(reviewTodos(r, stage([row(), row({ result: 'PENDING' })]), none, NOW)[0]).toMatchObject({ title: '5기 지원자 1명의 서류 결과를 정해 주세요', detail: '2명 중 1명을 정했습니다.', action: '미정 1명 보기', to: '/admin/recruit/applicants?rid=rct_5&result=pending' })
    expect(titles(stage([row()]), none)).toEqual(['5기 서류 결과를 확정해 주세요'])
    const locked = stage([row({ mailStatus: 'NOT_SENT' })], true)
    expect(titles(locked, stage([row({ result: 'PENDING', interviewAt: null })]))).toEqual(['5기 면접 일정을 정해 주세요'])
    expect(titles(locked, stage([row({ result: 'PENDING', interviewAt: '2027-02-25T14:00:00+09:00' })]))).toEqual(['5기 서류 결과 메일을 보내 주세요'])
  })

  it('면접 결과 → 확정 → 최종 메일. 면접 전인 사람만 남았으면 할 일이 없다', () => {
    const doc = stage([row()], true)
    expect(titles(doc, stage([row({ result: 'PENDING' })]))).toEqual(['5기 면접 결과를 정해 주세요'])
    expect(titles(doc, stage([row({ result: 'PENDING', interviewAt: '2027-02-25T14:00:00+09:00' })]))).toEqual([])
    expect(titles(doc, stage([row({ mailStatus: 'NOT_SENT' })]))).toEqual(['5기 면접 결과를 확정해 주세요'])
    expect(titles(doc, stage([row({ mailStatus: 'NOT_SENT' })], true))).toEqual(['5기 최종 결과 메일을 보내 주세요'])
    expect(titles(doc, stage([row()], true))).toEqual([])
  })

  it('보내지 못한 메일은 따로 한 줄', () => {
    expect(titles(stage([row({ mailStatus: 'FAILED' }), row({ mailStatus: 'FAILED' })], true), stage([row({ result: 'PENDING' })]))).toEqual(['5기 면접 결과를 정해 주세요', '5기 지원자 2명에게 결과 메일을 다시 보내 주세요'])
  })

  it('지원서가 없으면 할 일이 없다', () => {
    expect(titles(none, none)).toEqual([])
  })
})

describe('지금 할 일: 불러오기', () => {
  const list = <T,>(items: T[]) => Promise.resolve({ items, total: items.length, page: 1, pageSize: 100, totalPages: 1 })
  const recruit = (x: Partial<RecruitRepository>) => x as RecruitRepository
  /** 연결을 기다리는 사람 waiting 명 + 연결한 사람 한 명 */
  const users = (waiting: number) => ({ list: () => list([{ isActive: true, googleConnected: true }, ...Array.from({ length: waiting }, () => ({ isActive: true, googleConnected: false }))]) }) as unknown as UsersRepository

  it('지원서 API 가 아직 없는 서버(NOT_READY)에서도 나머지 할 일은 보인다. 다른 실패는 알린다', async () => {
    const closed = round({ rid: 'rct_4', cohort: 4, status: 'CLOSED', applyState: 'ENDED', applicationCount: 3 })
    const base = { listRecruitments: () => list([round(), closed]), getRoundForm: () => Promise.resolve(form()), getRoundCriteria: () => Promise.resolve(criteria()) }
    const todos = await loadTodos({ recruit: recruit({ ...base, listApplications: () => Promise.reject(new AdminRepoError('NOT_READY', '-')) }), users: users(2) }, NOW)
    expect(todos.map((x) => x.title)).toEqual(['5기 모집을 예약해 주세요', 'Google 계정을 연결하지 않은 사용자 2명을 확인해 주세요'])
    await expect(loadTodos({ recruit: recruit({ ...base, listApplications: () => Promise.reject(new AdminRepoError('NETWORK', '-')) }), users: users(0) }, NOW)).rejects.toThrow()
  })

  it('연결을 기다리는 사람이 없으면 줄이 없다', () => {
    expect(linkTodo(0)).toBeNull()
  })
})
