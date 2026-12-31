import { describe, expect, it } from 'vitest'
import { AdminRepoError } from '../common/errors'
import type { ApplicationRow, Stage } from './applications'
import type { StageSnapshot } from './progress'
import type { RecruitRepository } from './repository'
import { historyText, isMine, membersRegistered, nextPending, reviewFlow, toWhom } from './review'

const NOW = Date.parse('2027-03-12T12:00:00+09:00')
const row = (x: Partial<ApplicationRow> = {}): ApplicationRow => ({ aid: 'a1', name: '예시 지원자 01', maskedStudentId: '2026****01', major: '-', track: 'FE', submittedAt: '2027-03-01T10:00:00+09:00', aiScore: null, scoringStatus: 'DONE', stage: 'DOCUMENT', result: 'PENDING', resultFixed: false, interviewAt: null, mailStatus: 'NOT_SENT', ...x })
const snap = (rows: ApplicationRow[], locked = false): StageSnapshot => {
  const n = (r: ApplicationRow['result']) => rows.filter((x) => x.result === r).length
  return { rows, locked, lockedAt: locked ? '2027-03-11T18:00:00+09:00' : null, lockedBy: locked ? '운영진A' : null, summary: { total: rows.length, pass: n('PASS'), fail: n('FAIL'), pending: n('PENDING') } }
}
const pass = (x: Partial<ApplicationRow> = {}) => row({ result: 'PASS', ...x })
const at = '2027-03-14T14:00:00+09:00'

const flow = (stage: Stage, document: StageSnapshot, interview: StageSnapshot, x: { registered?: boolean | null; closed?: boolean; onlyPending?: boolean } = {}) => reviewFlow({ stage, document, interview, registered: null, closed: true, onlyPending: false, now: NOW, ...x })

describe('서류 심사 순서', () => {
  it('결과 → 확정 → 면접 일정 → 메일 → 면접으로, 다음 할 일은 하나', () => {
    const none = snap([])
    expect(flow('DOCUMENT', none, none).next).toBeNull()

    const some = snap([row(), pass({ aid: 'a2' })])
    expect(flow('DOCUMENT', some, snap([row({ aid: 'a2' })])).next).toEqual({ label: '미정 1명 보기', act: 'pending' })
    expect(flow('DOCUMENT', some, none, { onlyPending: true }).next).toEqual({ label: '한 명씩 심사하기', act: 'first' })
    expect(flow('DOCUMENT', some, none).steps[0]).toEqual({ label: '결과 정하기', done: false, note: '2명 중 1명 결정' })

    const done = [row({ result: 'FAIL' }), pass({ aid: 'a2' })]
    expect(flow('DOCUMENT', snap(done), none).next).toEqual({ label: '서류 결과 확정하기', act: 'lock' })
    // 접수 중에는 확정하지 않는다
    expect(flow('DOCUMENT', snap(done), none, { closed: false }).next).toBeNull()

    const waiting = snap([row({ aid: 'a2' })])
    const locked = flow('DOCUMENT', snap(done, true), waiting)
    expect(locked.next).toEqual({ label: '면접 일정 정하기', act: 'schedule' })
    expect(locked.steps.map((x) => [x.done, x.note])).toEqual([
      [true, undefined],
      [true, '3.11 18:00, 운영진A'],
      [false, '1명 중 0명 결정'],
      [false, undefined],
    ])
    const set = snap([row({ aid: 'a2', interviewAt: at })])
    expect(flow('DOCUMENT', snap([done[0], { ...done[1], interviewAt: at }], true), set).next).toEqual({ label: '서류 결과 메일 보내기', act: 'mail' })
    expect(flow('DOCUMENT', snap([{ ...done[0], mailStatus: 'SENT' }, { ...done[1], interviewAt: at, mailStatus: 'SENT' }], true), set).next).toEqual({ label: '면접 결과 정하기', act: 'interview' })
  })

  it('보내지 못한 사람만 남으면 다시 보내기, 한 명이면 이름으로', () => {
    const bad = pass({ interviewAt: at, mailStatus: 'FAILED' })
    const set = snap([row({ interviewAt: at })])
    expect(flow('DOCUMENT', snap([bad], true), set).next?.label).toBe('예시 지원자 01에게 다시 보내기')
    expect(flow('DOCUMENT', snap([bad, { ...bad, aid: 'a2' }], true), set).next?.label).toBe('2명에게 다시 보내기')
    expect(toWhom([bad, bad])).toBe('2명에게')
  })
})

describe('면접 심사 순서', () => {
  const doc = snap([pass({ interviewAt: at, mailStatus: 'SENT' })], true)
  it('서류를 확정해야 시작하고, 확정한 뒤에는 회원 등록 → 최종 메일', () => {
    const wait = snap([row({ interviewAt: at })])
    expect(flow('INTERVIEW', snap([pass()]), wait).next).toEqual({ label: '서류 결과 정하기', act: 'document' })
    expect(flow('INTERVIEW', doc, snap([row()])).next).toEqual({ label: '면접 일정 정하기', act: 'schedule' })
    expect(flow('INTERVIEW', doc, wait).next).toEqual({ label: '미정 1명 보기', act: 'pending' })
    expect(flow('INTERVIEW', doc, snap([pass({ interviewAt: at })])).next).toEqual({ label: '면접 결과 확정하기', act: 'lock' })
    const locked = snap([pass({ interviewAt: at })], true)
    expect(flow('INTERVIEW', doc, locked, { registered: false }).next).toEqual({ label: '합격자 회원으로 등록하기', act: 'register' })
    expect(flow('INTERVIEW', doc, locked, { registered: true }).next).toEqual({ label: '최종 결과 메일 보내기', act: 'mail' })
    expect(flow('INTERVIEW', doc, snap([pass({ interviewAt: at, mailStatus: 'SENT' })], true), { registered: true }).next).toBeNull()
  })
})

describe('다음 미정 지원자', () => {
  const pool = ['a', 'b', 'c', 'd'].map((aid) => ({ aid, result: aid === 'b' ? ('PASS' as const) : ('PENDING' as const) }))
  it('목록에서 뒤 → 앞 → 목록 밖. 이 지원자는 세지 않는다', () => {
    expect(nextPending('a', ['a', 'b', 'c'], pool)).toEqual({ aid: 'c', left: 2 })
    expect(nextPending('c', ['a', 'b', 'c'], pool)).toEqual({ aid: 'a', left: 2 })
    expect(nextPending('b', ['b'], pool)).toEqual({ aid: 'a', left: 3 })
    expect(nextPending('a', ['a'], [{ aid: 'a', result: 'PENDING' }])).toEqual({ aid: null, left: 0 })
  })
})

describe('처리 이력 문장', () => {
  it('서버가 코드로 주는 값도 우리말로, 조사도 맞춘다', () => {
    expect(historyText({ action: '결과 변경', before: '미정', after: '서류 합격' })).toBe('결과 변경: 미정에서 서류 합격으로')
    expect(historyText({ action: 'RESULT_CHANGED', before: 'PENDING', after: 'PASS' })).toBe('결과 변경: 미정에서 합격으로')
    expect(historyText({ action: 'STAGE_UNLOCKED', before: null, after: null })).toBe('결과 확정 해제')
    expect(historyText({ action: 'STAGE_UNLOCKED', before: null, after: '합격 인원 조정' })).toBe('결과 확정 해제: 합격 인원 조정')
    expect(historyText({ action: '채점', before: null, after: '76점' })).toBe('채점: 76점')
    expect(historyText({ action: '지원서 제출', before: null, after: null })).toBe('지원서 제출')
  })
})

describe('처리 이력의 면접 시각과 전형', () => {
  it('면접 시각은 화면의 다른 날짜와 같은 모양으로', () => {
    const [a, b] = ['2027-03-05T10:00:00+09:00', '2027-03-06T14:30:00+09:00']
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: null, after: a })).toBe('면접 일정: 2027.3.5(금) 10:00')
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: a, after: b })).toBe('면접 일정: 2027.3.5(금) 10:00에서 2027.3.6(토) 14:30으로')
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: a, after: '삭제' })).toBe('면접 일정 삭제: 2027.3.5(금) 10:00')
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: null, after: '삭제' })).toBe('면접 일정 삭제')
  })

  it('길이와 장소까지 적힌 한 줄(021)도 같은 모양으로', () => {
    const [a, b] = ['2027-03-05 10:30 · 30분 · 신공학관 회의실', '2027-03-05 14:00 · 30분']
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: null, after: a })).toBe('면접 일정: 2027.3.5(금) 10:30, 30분, 신공학관 회의실')
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: a, after: b })).toBe('면접 일정: 2027.3.5(금) 10:30, 30분, 신공학관 회의실에서 2027.3.5(금) 14:00, 30분으로')
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: a, after: '삭제' })).toBe('면접 일정 삭제: 2027.3.5(금) 10:30, 30분, 신공학관 회의실')
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: null, after: '면접관 변경' })).toBe('면접 일정: 면접관 변경')
  })

  it('서버가 전형을 주면 서류와 면접을 가려 적고, 없으면 적지 않는다', () => {
    expect(historyText({ action: 'RESULT_CHANGED', before: 'PASS', after: 'FAIL', stage: 'DOCUMENT' })).toBe('서류 결과 변경: 합격에서 불합격으로')
    expect(historyText({ action: 'STAGE_CONFIRMED', before: null, after: null, stage: 'INTERVIEW' })).toBe('면접 결과 확정')
    expect(historyText({ action: 'INTERVIEW_SCHEDULED', before: null, after: '삭제', stage: 'INTERVIEW' })).toBe('면접 일정 삭제')
    expect(historyText({ action: 'RESULT_CHANGED', before: 'PASS', after: 'PENDING', stage: null })).toBe('결과 변경: 합격에서 미정으로')
  })
})

describe('내 의견', () => {
  it('쓴 사람의 id 로, 서버가 id 를 주지 않으면 이름으로 가린다', () => {
    const me = { id: 'u1', name: '운영진A' }
    expect(isMine({ reviewerId: 'u1', reviewerName: '예전 이름' }, me)).toBe(true)
    expect(isMine({ reviewerId: 'u2', reviewerName: '운영진A' }, me)).toBe(false)
    expect(isMine({ reviewerId: null, reviewerName: '운영진A' }, me)).toBe(true)
  })
})

describe('회원 등록 여부', () => {
  const repo = (previewResultMails: () => Promise<unknown>) => ({ previewResultMails }) as unknown as RecruitRepository
  it('목록이 등록 여부를 주면 그대로 쓴다', async () => {
    const never = repo(() => Promise.reject(new Error('부르지 않는다')))
    await expect(membersRegistered(never, 'r', [{ registered: true }, { registered: true }])).resolves.toBe(true)
    await expect(membersRegistered(never, 'r', [{ registered: true }, { registered: false }])).resolves.toBe(false)
  })
  it('목록이 모르면 최종 결과 메일 미리보기로: 먼저 등록하라고 하거나 메일이 아직 없으면 아직', async () => {
    await expect(membersRegistered(repo(async () => ({})), 'r', [{}])).resolves.toBe(true)
    const not = new AdminRepoError('CONFLICT', '먼저 등록해 주세요.', { detail: { code: 'MEMBERS_NOT_REGISTERED' } })
    await expect(membersRegistered(repo(() => Promise.reject(not)), 'r', [{}])).resolves.toBe(false)
    await expect(membersRegistered(repo(() => Promise.reject(new AdminRepoError('NOT_READY', '아직'))), 'r', [{}])).resolves.toBe(false)
    await expect(membersRegistered(repo(() => Promise.reject(new Error('끊김'))), 'r', [{}])).rejects.toThrow('끊김')
  })
})
