import { describe, expect, it } from 'vitest'
import { AdminRepoError } from '../common/errors'
import { loadProgress, stepsOf, type RoundProgress, type StageSnapshot } from './progress'
import type { RecruitRepository } from './repository'
import type { Recruitment, RoundCriteria, RoundForm } from './rounds'
import { roundNow } from '../../recruit/roundNow'

const NOW = Date.parse('2027-02-10T12:00:00+09:00')
const round = (x: Partial<Recruitment> = {}): Recruitment => ({
  rid: 'rct_5',
  cohort: 5,
  title: '5기 일반 멤버 모집',
  status: 'DRAFT',
  applyState: 'NOT_PUBLISHED',
  applyStartAt: '2027-02-20T00:00:00+09:00',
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
const progress = (x: Partial<RoundProgress> = {}): RoundProgress => ({ form: form(), criteria: criteria(), document: null, interview: null, ...x })
const now = (r: Recruitment, p: RoundProgress, at = NOW) => {
  const { steps, current } = stepsOf(r, p, at)
  return current < 0 ? null : [steps[current].id, steps[current].badge?.label]
}

type Row = StageSnapshot['rows'][number]
const row = (x: Partial<Row> = {}): Row => ({ aid: 'a1', name: '예시', maskedStudentId: '2026****01', major: '-', track: 'FE', submittedAt: '2027-02-10T10:00:00+09:00', aiScore: null, scoringStatus: 'DONE', stage: 'DOCUMENT', result: 'PASS', resultFixed: false, interviewAt: '2027-03-13T14:00:00+09:00', mailStatus: 'SENT', ...x })
const stage = (rows: Row[], locked = false): StageSnapshot => {
  const n = (r: Row['result']) => rows.filter((x) => x.result === r).length
  return { rows, locked, lockedAt: null, lockedBy: null, summary: { total: rows.length, pass: n('PASS'), fail: n('FAIL'), pending: n('PENDING') } }
}

describe('모집 진행 순서', () => {
  it('준비: 질문 → 평가 기준 → 게시 → 예약. 끝나지 않은 첫 단계가 지금', () => {
    const none = form({ version: 0, questions: [], status: 'DRAFT', publishedVersion: null })
    const draft = form({ status: 'DRAFT', publishedVersion: null })
    const noCriteria = criteria({ version: 0, items: [] })
    expect(now(round(), progress({ form: none, criteria: noCriteria }))).toEqual(['questions', undefined])
    expect(now(round(), progress({ form: draft, criteria: noCriteria }))).toEqual(['criteria', undefined])
    expect(now(round(), progress({ form: draft, criteria: criteria({ items: [{ itemId: 'c1', name: '동기', questionIds: ['없음'], guide: '-', weight: 100 }] }) }))).toEqual(['criteria', '수정 필요'])
    expect(now(round(), progress({ form: draft }))).toEqual(['publish', undefined])
    expect(now(round(), progress({ form: form({ version: 2, status: 'DRAFT' }) }))).toEqual(['publish', '수정한 질문 있음'])
    expect(now(round(), progress())).toEqual(['reserve', undefined])
  })

  it('예약 → 접수 → 마감. 예약을 취소하면 다시 예약이 지금 할 일', () => {
    const reserved = round({ status: 'SCHEDULED', applyState: 'BEFORE_START' })
    expect(now(reserved, progress())).toEqual(['receive', '시작 전'])
    expect(stepsOf(reserved, progress(), NOW).steps[3].text).toBe('2월\u00a020일(토) 00:00 시작으로 예약했습니다.')
    expect(now(round({ status: 'OPEN', applyState: 'OPEN' }), progress())).toEqual(['receive', '모집 중'])
    const canceled = round({ status: 'CLOSED', applyState: 'CLOSED_MANUALLY', closedManually: true })
    expect(now(canceled, progress())).toEqual(['reserve', undefined])
    expect(roundNow(canceled, progress(), NOW)).toMatchObject({ title: '모집 예약을 취소했습니다', action: { label: '다시 예약하기', act: 'reopen' } })
  })

  it('심사: 서류 → 면접 → 회원 등록. 실패한 메일도 남은 메일로 센다', () => {
    const closed = round({ status: 'CLOSED', applyState: 'ENDED', applicationCount: 2 })
    const after = Date.parse('2027-03-20T12:00:00+09:00')
    const at = (document: StageSnapshot, interview: StageSnapshot) => now(closed, progress({ document, interview }), after)
    expect(at(stage([row(), row({ result: 'PENDING' })]), stage([]))).toEqual(['document', '미정 1명'])
    expect(at(stage([row()]), stage([]))).toEqual(['document', '확정 전'])
    expect(at(stage([row()], true), stage([row({ result: 'PENDING', interviewAt: null })]))).toEqual(['document', '면접 일정 필요'])
    expect(at(stage([row({ mailStatus: 'FAILED' })], true), stage([row({ result: 'PENDING' })]))).toEqual(['document', '메일 1명 남음'])
    expect(at(stage([row()], true), stage([row({ result: 'PENDING' })]))).toEqual(['interview', '미정 1명'])
    expect(at(stage([row()], true), stage([row({ mailStatus: 'NOT_SENT' })], true))).toEqual(['register', '메일 1명 남음'])
    expect(at(stage([row()], true), stage([row()], true))).toBeNull()
  })

  it('지원자 없이 마감한 회차와, 지원서 API 가 아직 없는 서버', async () => {
    const empty = round({ status: 'CLOSED', applyState: 'ENDED' })
    expect(now(empty, progress())).toBeNull()
    expect(roundNow(empty, progress(), NOW).title).toBe('접수된 지원서가 없습니다')
    const closed = round({ status: 'CLOSED', applyState: 'ENDED', applicationCount: 3 })
    const repo = { getRoundForm: () => Promise.resolve(form()), getRoundCriteria: () => Promise.resolve(criteria()), listApplications: () => Promise.reject(new AdminRepoError('NOT_READY', '-')) } as unknown as RecruitRepository
    const p = await loadProgress(repo, closed)
    expect([p.document, p.interview]).toEqual([null, null])
    expect(roundNow(closed, p, NOW).title).toBe('3명이 지원했습니다')
  })

  it('지금 할 일은 대시보드와 같은 문장에서 기수만 뺀다. 이 화면에서 하는 일은 버튼으로', () => {
    expect(roundNow(round(), progress(), NOW)).toEqual({ title: '모집을 예약해 주세요', detail: '예약하면 2월\u00a020일(토) 00:00에 자동으로 시작됩니다.', action: { label: '모집 예약하기', act: 'reserve' } })
    expect(roundNow(round(), progress({ form: form({ version: 2, status: 'DRAFT' }) }), NOW)).toMatchObject({ title: '수정한 질문을 게시해 주세요', action: { to: '/admin/recruit/form?rid=rct_5' } })
    expect(roundNow(round({ status: 'OPEN', applyState: 'OPEN' }), progress(), NOW).action).toBeUndefined()
  })
})
