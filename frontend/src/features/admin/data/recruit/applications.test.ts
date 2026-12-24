import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createSessionStore } from '../auth/session'
import type { AdminRepoError } from '../common/errors'
import { setMockOptions } from '../common/mockContext'
import { createMockAdminRepositories } from '../repositories'
import { createAdminSeed } from '../seed'
import { createAdminStore, memoryStorage } from '../store'
import { interviewConflicts, itemScore, resultSkip, summarize, totalOf, validateInterview } from './applications'
import { SCORING_SIM_MS } from './applicationsMock'

const NOW = Date.parse('2026-12-14T03:00:00Z')
beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))
afterEach(() => vi.useRealTimers())

async function signedIn({ sample = true } = {}) {
  const storage = memoryStorage()
  const store = createAdminStore({ storage, now: () => NOW, seed: (ctx) => createAdminSeed({ ...ctx, sample }) })
  const repos = createMockAdminRepositories({ store, session: createSessionStore(storage), now: () => NOW })
  await repos.auth.enter('user-admin-a')
  return { store, recruit: repos.recruit }
}
const rejects = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('실패해야 합니다')
    },
    (e: AdminRepoError) => e,
  )
const pass = { result: 'PASS' as const, resultFixed: false, mailStatus: 'NOT_SENT' as const }
const pending = { ...pass, result: 'PENDING' as const }

describe('지원서 규칙 (API-RCT-016 · 019 · 021)', () => {
  it('점수: 항목 점수 = level / 5 × weight (소수 1자리), 총점 = 합', () => {
    expect(itemScore(3, 30)).toBe(18)
    expect(itemScore(4, 33)).toBe(26.4)
    expect(totalOf([{ score: 26.4 }, { score: 18 }, { score: 0.2 }])).toBe(44.6)
  })
  it('결과를 못 바꾸는 경우: 메일 발송 완료(고정) · 서류 합격이 아닌 면접 · 삭제', () => {
    expect(resultSkip({ stages: { DOCUMENT: pass, INTERVIEW: pending }, deleted: null }, 'INTERVIEW')).toBeNull()
    expect(resultSkip({ stages: { DOCUMENT: pending, INTERVIEW: pending }, deleted: null }, 'INTERVIEW')).toBe('NOT_ELIGIBLE')
    expect(resultSkip({ stages: { DOCUMENT: { ...pass, resultFixed: true }, INTERVIEW: pending }, deleted: null }, 'DOCUMENT')).toBe('RESULT_FIXED')
  })
  it('결과 수: 면접 전형은 서류 합격자만', () => {
    const list = [{ stages: { DOCUMENT: pass, INTERVIEW: pass } }, { stages: { DOCUMENT: pass, INTERVIEW: pending } }, { stages: { DOCUMENT: { ...pass, result: 'FAIL' as const }, INTERVIEW: pending } }]
    expect(summarize(list, 'DOCUMENT')).toEqual({ total: 3, pass: 2, fail: 1, pending: 0 })
    expect(summarize(list, 'INTERVIEW')).toEqual({ total: 2, pass: 1, fail: 0, pending: 1 })
  })
  it('면접: 10분 단위 · 면접관 활성 운영진 1명 이상 · 같은 면접관 시간 겹침', () => {
    const input = { startAt: '2026-09-12T14:00:00+09:00', location: '', interviewers: ['b'] }
    expect(validateInterview(input, ['b'])).toEqual({})
    expect(Object.keys(validateInterview({ ...input, startAt: '2026-09-12T14:05:00+09:00', interviewers: [] }, ['b'])).sort()).toEqual(['interviewers', 'startAt'])
    expect(validateInterview({ ...input, interviewers: ['d'] }, ['b']).interviewers).toMatch(/활성 운영진/)
    const others = [{ aid: 'x', interview: { startAt: '2026-09-12T13:40:00+09:00', durationMin: 30, location: '', interviewers: ['b', 'c'] } }]
    expect(interviewConflicts(input, others, 'me')).toEqual(['b'])
    expect(interviewConflicts({ ...input, startAt: '2026-09-12T14:10:00+09:00' }, others, 'me')).toEqual([])
  })
})

describe('지원서 예시 저장소', () => {
  it('프로토타입 보기에는 지원서가 없다 (지어내지 않는다)', async () => {
    const { recruit } = await signedIn({ sample: false })
    const list = await recruit.listApplications('rct_4', {})
    expect(list.total).toBe(0)
  })

  it('예시 화면: 4기 회차에 예시 지원자 25명, 기본 제출일 최신순 10명, 학번은 가림', async () => {
    const { recruit } = await signedIn()
    const list = await recruit.listApplications('rct_4', {})
    expect(list).toMatchObject({ total: 25, pageSize: 10, criteriaVersion: 1, lock: { locked: true, lockedBy: '운영진A' } })
    expect(list.items[0].name).toMatch(/^예시 지원자 \d\d$/)
    expect(list.items[0].maskedStudentId).toMatch(/\*/)
    const times = list.items.map((r) => r.submittedAt)
    expect([...times].sort().reverse()).toEqual(times)
    expect(list.items.every((r) => r.submittedAt >= '2026-09-03' && r.submittedAt <= '2026-09-11')).toBe(true)
    expect((await recruit.listRecruitments()).items[0].applicationCount).toBe(25)
  })

  it('거르기: 면접 전형은 서류 합격자만, 결과 · 파트 · 검색, 점수순은 점수 없는 것을 맨 뒤로', async () => {
    const { recruit } = await signedIn()
    const doc = await recruit.listApplications('rct_4', { pageSize: 100 })
    const interview = await recruit.listApplications('rct_4', { stage: 'INTERVIEW', pageSize: 100 })
    expect(interview.total).toBe(doc.items.filter((r) => r.result === 'PASS').length)
    expect(interview.summary.total).toBe(interview.total)
    const fail = await recruit.listApplications('rct_4', { result: 'FAIL', pageSize: 100 })
    expect(fail.items.every((r) => r.result === 'FAIL')).toBe(true)
    expect((await recruit.listApplications('rct_4', { track: 'FE', pageSize: 100 })).items.every((r) => r.track === 'FE')).toBe(true)
    expect((await recruit.listApplications('rct_4', { keyword: '예시 지원자 07' })).total).toBe(1)
    const byScore = (await recruit.listApplications('rct_4', { sort: 'aiScore', pageSize: 100 })).items
    const scores = byScore.map((r) => r.aiScore)
    const firstNull = scores.indexOf(null)
    expect(scores.slice(firstNull).every((x) => x === null)).toBe(true)
    expect(scores.slice(0, firstNull)).toEqual([...scores.slice(0, firstNull)].sort((a, b) => b! - a!))
  })

  it('상세: 원본 개인정보 · 지원폼 질문 순서의 응답 · 채점 항목 · 이력', async () => {
    const { recruit } = await signedIn()
    const a = await recruit.getApplication('app-4-01')
    expect(a.applicant).toMatchObject({ name: '예시 지원자 01', studentId: '2026100001', email: 'applicant01@example.com' })
    expect(a.answers.map((x) => x.questionId)).toEqual(['q-motivation', 'q-experience', 'q-plan', 'q-session', 'q-link'])
    expect(a.scoring.status).toBe('DONE')
    expect(a.scoring.totalScore).toBe(totalOf(a.scoring.items))
    expect(a.history.at(-1)?.action).toBe('지원서 제출')
  })

  it('예시 시점: 서류 전형은 확정 · 결과 메일 발송 끝(2명 실패), 면접 전형은 진행 중 · 메일 전', async () => {
    const { recruit } = await signedIn()
    const doc = await recruit.listApplications('rct_4', { pageSize: 100 })
    expect(doc.summary.pending).toBe(0)
    expect(doc.items.filter((r) => r.mailStatus === 'FAILED')).toHaveLength(2)
    expect(doc.items.every((r) => r.resultFixed === (r.mailStatus === 'SENT'))).toBe(true)
    const interview = await recruit.listApplications('rct_4', { stage: 'INTERVIEW', pageSize: 100 })
    expect(interview.lock.locked).toBe(false)
    expect(interview.summary.pending).toBeGreaterThan(0)
    expect(interview.items.every((r) => r.mailStatus === 'NOT_SENT' && !r.resultFixed)).toBe(true)
    // 채점은 모두 끝났다 (산정 실패만 남음)
    expect(doc.items.every((r) => r.scoringStatus === 'DONE' || r.scoringStatus === 'FAILED')).toBe(true)
  })

  it('결과 일괄 변경: 고정 · 자격 없음 · 없음은 제외하고 이력을 남긴다. 서류 합격을 거두면 면접 결과 · 일정도 비운다', async () => {
    const { recruit } = await signedIn()
    const doc = (await recruit.listApplications('rct_4', { pageSize: 100 })).items
    const fixed = doc.find((r) => r.resultFixed)!
    // 확정된 전형은 결과를 바꿀 수 없다
    expect((await rejects(recruit.changeResults('rct_4', 'DOCUMENT', [{ aid: fixed.aid, result: 'FAIL' }]))).code).toBe('CONFLICT')
    await recruit.setStageLock('rct_4', 'DOCUMENT', { locked: false, reason: '발송 실패 지원자 결과 다시 확인' })
    // 결과 메일 발송에 실패한 지원자는 바꿀 수 있다
    const open = doc.find((r) => !r.resultFixed && r.result === 'FAIL')!
    const r = await recruit.changeResults('rct_4', 'DOCUMENT', [
      { aid: fixed.aid, result: 'FAIL' },
      { aid: open.aid, result: 'PASS' },
      { aid: 'none', result: 'PASS' },
    ])
    expect(r.updated).toEqual([open.aid])
    expect(r.skipped).toEqual([
      { aid: fixed.aid, reason: 'RESULT_FIXED' },
      { aid: 'none', reason: 'NOT_FOUND' },
    ])
    expect((await recruit.getApplication(open.aid)).history[0]).toMatchObject({ action: '결과 변경', before: '서류 불합격', after: '서류 합격', actorName: '운영진A' })
    const withInterview = doc.find((x) => !x.resultFixed && x.result === 'PASS')!
    expect((await recruit.getApplication(withInterview.aid)).stages.INTERVIEW.interviewAt).not.toBeNull()
    await recruit.changeResults('rct_4', 'DOCUMENT', [{ aid: withInterview.aid, result: 'FAIL' }])
    expect((await recruit.getApplication(withInterview.aid)).stages.INTERVIEW.interviewAt).toBeNull()
    expect((await recruit.changeResults('rct_4', 'INTERVIEW', [{ aid: open.aid, result: 'PASS' }])).updated).toEqual([open.aid])
    const docFail = doc.find((x) => x.result === 'FAIL' && x.aid !== open.aid)!
    expect((await recruit.changeResults('rct_4', 'INTERVIEW', [{ aid: docFail.aid, result: 'PASS' }])).skipped).toEqual([{ aid: docFail.aid, reason: 'NOT_ELIGIBLE' }])
  })

  it('전형 확정: 미정이 남으면 409, 확정하면 결과 변경 409 · 다시 채점 409, 해제는 사유 필수', async () => {
    const { recruit } = await signedIn()
    // 서류 전형은 확정된 상태: 다시 채점 409, 해제는 사유 필수
    const done = (await recruit.listApplications('rct_4', { scoringStatus: 'DONE' })).items[0]
    expect((await rejects(recruit.rescoreApplication(done.aid))).message).toMatch(/확정/)
    expect((await rejects(recruit.setStageLock('rct_4', 'DOCUMENT', { locked: false }))).fields).toHaveProperty('reason')
    expect((await recruit.setStageLock('rct_4', 'DOCUMENT', { locked: false, reason: '결과 다시 확인' })).locked).toBe(false)
    expect((await recruit.getApplication(done.aid)).history[0]).toMatchObject({ action: '서류 결과 확정 해제', after: '결과 다시 확인' })
    // 면접 전형: 미정이 남으면 409, 다 정하면 확정, 확정하면 결과 변경 409
    expect((await rejects(recruit.setStageLock('rct_4', 'INTERVIEW', { locked: true }))).code).toBe('CONFLICT')
    const pend = (await recruit.listApplications('rct_4', { stage: 'INTERVIEW', result: 'PENDING', pageSize: 100 })).items
    await recruit.changeResults('rct_4', 'INTERVIEW', pend.map((r) => ({ aid: r.aid, result: 'FAIL' as const })))
    const locked = await recruit.setStageLock('rct_4', 'INTERVIEW', { locked: true })
    expect(locked).toMatchObject({ stage: 'INTERVIEW', locked: true, lockedBy: '운영진A' })
    expect((await recruit.listApplications('rct_4', { stage: 'INTERVIEW' })).lock.locked).toBe(true)
    expect((await rejects(recruit.changeResults('rct_4', 'INTERVIEW', [{ aid: pend[0].aid, result: 'PASS' }]))).code).toBe('CONFLICT')
  })

  it('면접 일정: 서류 합격자만, 같은 면접관 겹침 409, 서류 결과 메일을 보낸 뒤 바꾸면 noticeRequired', async () => {
    const { recruit } = await signedIn()
    const rows = (await recruit.listApplications('rct_4', { stage: 'INTERVIEW', pageSize: 100 })).items
    const target = rows.find((r) => !r.resultFixed && r.interviewAt)!
    const detail = await recruit.getApplication(target.aid)
    const other = rows.find((r) => r.aid !== target.aid && r.interviewAt)!
    const otherDetail = await recruit.getApplication(other.aid)
    const clash = { startAt: otherDetail.stages.INTERVIEW.interviewAt!, location: '', interviewers: otherDetail.stages.INTERVIEW.interviewers }
    expect((await rejects(recruit.setInterview(target.aid, clash))).code).toBe('CONFLICT')
    const r = await recruit.setInterview(target.aid, { startAt: '2026-09-14T17:00:00+09:00', durationMin: 40, location: '신공학관 (예시)', interviewers: ['user-admin-a'] })
    expect(r.noticeRequired).toBe(detail.stages.DOCUMENT.mailStatus === 'SENT')
    const notPassed = (await recruit.listApplications('rct_4', { result: 'FAIL', pageSize: 1 })).items[0]
    expect((await rejects(recruit.setInterview(notPassed.aid, { startAt: '2026-09-14T17:00:00+09:00', location: '', interviewers: ['user-admin-a'] }))).code).toBe('CONFLICT')
    expect((await rejects(recruit.setInterview(target.aid, { startAt: '2026-09-14T17:00:00+09:00', location: '', interviewers: ['user-admin-d'] }))).code).toBe('VALIDATION')
  })

  it('다시 채점: 분석 중 → 잠시 뒤 지금 기준으로 완료, 채점 중이면 409', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const { recruit } = await signedIn()
    await recruit.setStageLock('rct_4', 'DOCUMENT', { locked: false, reason: '산정 실패 다시 채점' })
    const failed = (await recruit.listApplications('rct_4', { scoringStatus: 'FAILED' })).items[0]
    expect(await recruit.rescoreApplication(failed.aid)).toEqual({ aid: failed.aid, scoringStatus: 'RUNNING', criteriaVersion: 1 })
    expect((await rejects(recruit.rescoreApplication(failed.aid))).message).toMatch(/채점 중/)
    vi.advanceTimersByTime(SCORING_SIM_MS)
    const after = await recruit.getApplication(failed.aid)
    expect(after.scoring).toMatchObject({ status: 'DONE', criteriaVersion: 1 })
    expect(after.history[0]).toMatchObject({ action: '채점', actorName: '시스템' })
  })

  it('검토 메모는 운영진별로 하나 (본인 것만 고침), 이메일 수정은 같은 회차 중복 409 · 이력은 가림, 삭제는 사유 필수 · 등록 끝나면 409', async () => {
    const { store, recruit } = await signedIn()
    await recruit.saveReview('app-4-02', { memo: '예시 메모', manualScore: 70 })
    await recruit.saveReview('app-4-02', { memo: '예시 메모 고침', manualScore: null })
    const a = await recruit.getApplication('app-4-02')
    expect(a.reviews.filter((r) => r.reviewerName === '운영진A')).toEqual([expect.objectContaining({ memo: '예시 메모 고침', manualScore: null })])
    expect((await rejects(recruit.saveReview('app-4-02', { memo: '', manualScore: 101 }))).fields).toHaveProperty('manualScore')

    expect((await rejects(recruit.updateApplicantEmail('app-4-02', 'applicant03@example.com'))).code).toBe('CONFLICT')
    await recruit.updateApplicantEmail('app-4-02', 'New02@Example.com ')
    const b = await recruit.getApplication('app-4-02')
    expect(b.applicant.email).toBe('new02@example.com')
    expect(b.history[0]).toMatchObject({ action: '이메일 수정', before: 'ap***@example.com', after: 'ne***@example.com' })

    expect((await rejects(recruit.deleteApplication('app-4-02', ' '))).fields).toHaveProperty('reason')
    // 예시 시점에는 합격자 등록 전이라 등록 끝난 지원서를 만들어 확인 (등록은 API-RCT-027 작업에서)
    store.set('recruit', (s) => ({ ...s, applications: s.applications.map((x) => (x.aid === 'app-4-01' ? { ...x, registered: true } : x)) }))
    expect((await rejects(recruit.deleteApplication('app-4-01', '중복 지원'))).code).toBe('CONFLICT')
    await recruit.deleteApplication('app-4-02', '본인 요청으로 취소')
    expect((await rejects(recruit.getApplication('app-4-02'))).code).toBe('NOT_FOUND')
    expect((await recruit.listApplications('rct_4', {})).total).toBe(24)
  })

  it('합격자 등록: 면접 전형 확정 전 409, 최종 합격자 전체를 일반 회원으로 (같은 학번은 이미 회원), 다시 눌러도 안전, 등록 뒤 최종 메일 가능', async () => {
    const { store, recruit } = await signedIn()
    expect((await rejects(recruit.registerMembers('rct_4', 'ALL_FINAL_PASS'))).message).toMatch(/면접 결과를 먼저 확정/)
    const pend = (await recruit.listApplications('rct_4', { stage: 'INTERVIEW', result: 'PENDING', pageSize: 100 })).items
    await recruit.changeResults('rct_4', 'INTERVIEW', pend.map((r) => ({ aid: r.aid, result: 'FAIL' as const })))
    await recruit.setStageLock('rct_4', 'INTERVIEW', { locked: true })
    const finals = (await recruit.listApplications('rct_4', { stage: 'INTERVIEW', result: 'PASS', pageSize: 100 })).items
    const before = store.get('users').users.length

    const r = await recruit.registerMembers('rct_4', 'ALL_FINAL_PASS')
    expect(r.cohort).toBe(4)
    expect(r.items.map((i) => i.aid).sort()).toEqual(finals.map((f) => f.aid).sort())
    expect(r.counts).toEqual({ created: finals.length - 1, alreadyMember: 1, invitationFailed: 0, failed: 0 })
    expect(r.items.find((i) => i.aid === 'app-4-09')).toMatchObject({ status: 'ALREADY_MEMBER', userId: expect.any(String) })
    const made = store.get('users').users.slice(before)
    expect(made).toHaveLength(finals.length - 1)
    expect(made.every((u) => u.role === 'GENERAL' && u.cohort === 4 && u.googleEmail === null)).toBe(true)
    const a = await recruit.getApplication(finals[0].aid)
    expect(a.registered).toBe(true)
    expect(a.history[0]).toMatchObject({ action: '회원 등록', actorName: '운영진A' })

    // 다시 눌러도 안전: 모두 이미 회원, 회원 수 그대로
    expect((await recruit.registerMembers('rct_4', 'ALL_FINAL_PASS')).counts).toEqual({ created: 0, alreadyMember: finals.length, invitationFailed: 0, failed: 0 })
    expect(store.get('users').users).toHaveLength(before + finals.length - 1)
    // 최종 합격자가 아니면 실패
    expect((await recruit.registerMembers('rct_4', ['app-4-02'])).items).toEqual([{ aid: 'app-4-02', status: 'FAILED', userId: null, reason: '최종 합격자가 아닙니다.' }])
    // 등록을 마쳤으니 최종 결과 메일 미리보기가 열린다, 등록된 지원서는 삭제 409
    expect((await recruit.previewResultMails('rct_4', { stage: 'FINAL', targets: 'ALL' })).counts.FINAL_PASS).toBe(finals.length)
    expect((await rejects(recruit.deleteApplication(finals[0].aid, '중복 지원'))).code).toBe('CONFLICT')
  })
})
