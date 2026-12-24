import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createSessionStore } from '../auth/session'
import type { AdminRepoError } from '../common/errors'
import { setMockOptions } from '../common/mockContext'
import { createMockAdminRepositories } from '../repositories'
import { createAdminSeed } from '../seed'
import { createAdminStore, memoryStorage } from '../store'
import { mailExclusion, renderMail, simulateMail, templateFor, unknownVariables, validateTemplate, variablesFor } from './mail'
import { MAIL_SIM_MS } from './mailMock'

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
/** 발송 흉내를 끝까지 돌린다 */
const flush = (n = 40) => vi.advanceTimersByTime(MAIL_SIM_MS * n)

describe('메일 규칙 (API-RCT-022 · 023 · 024)', () => {
  it('변수: 면접 일시 · 장소는 서류 합격에서만, 모르는 변수는 저장 막기', () => {
    expect(variablesFor('DOC_PASS').map((v) => v.key)).toContain('interviewAt')
    expect(variablesFor('DOC_FAIL').map((v) => v.key)).not.toContain('interviewAt')
    expect(unknownVariables('{{name}} {{ phone }} {{interviewAt}}', 'FINAL_PASS')).toEqual(['{{ phone }}', '{{interviewAt}}'])
    expect(validateTemplate('DOC_FAIL', { subject: '', bodyMarkdown: '{{phone}}' })).toEqual({ subject: '메일 제목을 입력해 주세요.', bodyMarkdown: '사용할 수 없는 변수가 있습니다: {{phone}}' })
    expect(renderMail('{{name}}님 {{ cohort }} {{phone}}', { name: '예시', cohort: '5기' })).toBe('예시님 5기 {{phone}}')
  })
  it('결과 → 템플릿, 제외 사유: 미정 · 면접 일정 없음 · 이미 발송 · 삭제, 면접 전형은 서류 합격자만', () => {
    expect(templateFor('DOCUMENT', 'PASS')).toBe('DOC_PASS')
    expect(templateFor('INTERVIEW', 'FAIL')).toBe('FINAL_FAIL')
    expect(templateFor('INTERVIEW', 'PENDING')).toBeNull()
    const st = (result: 'PASS' | 'FAIL' | 'PENDING', mailStatus: 'NOT_SENT' | 'SENT' | 'FAILED' = 'NOT_SENT') => ({ result, resultFixed: mailStatus === 'SENT', mailStatus })
    const iv = { startAt: '2026-09-14T14:00:00+09:00', durationMin: 30, location: '', interviewers: ['b'] }
    expect(mailExclusion({ stages: { DOCUMENT: st('PENDING'), INTERVIEW: st('PENDING') }, interview: null, deleted: null }, 'DOCUMENT')).toBe('RESULT_PENDING')
    expect(mailExclusion({ stages: { DOCUMENT: st('PASS'), INTERVIEW: st('PENDING') }, interview: null, deleted: null }, 'DOCUMENT')).toBe('INTERVIEW_NOT_SCHEDULED')
    expect(mailExclusion({ stages: { DOCUMENT: st('PASS', 'SENT'), INTERVIEW: st('PENDING') }, interview: iv, deleted: null }, 'DOCUMENT')).toBe('ALREADY_SENT')
    expect(mailExclusion({ stages: { DOCUMENT: st('PASS', 'FAILED'), INTERVIEW: st('PENDING') }, interview: iv, deleted: null }, 'DOCUMENT')).toBeNull()
    expect(mailExclusion({ stages: { DOCUMENT: st('FAIL'), INTERVIEW: st('PENDING') }, interview: null, deleted: null }, 'INTERVIEW')).toBe('RESULT_PENDING')
  })
  it('예시 발송: bounce 는 늘 주소 오류, busy 는 처음 한 번만 실패', () => {
    expect(simulateMail('bounce07@example.com', 3)).toBe('INVALID_EMAIL')
    expect(simulateMail('busy10@example.com', 1)).toBe('SEND_FAILED')
    expect(simulateMail('busy10@example.com', 2)).toBeNull()
    expect(simulateMail('applicant01@example.com', 1)).toBeNull()
  })
})

describe('메일 예시 저장소', () => {
  it('템플릿 4개 · 변수 7개. 저장하면 버전이 오르고, 못 쓰는 변수는 400. 테스트 메일은 내 주소(가림)로', async () => {
    const { recruit } = await signedIn({ sample: false })
    const { templates, variables } = await recruit.listMailTemplates()
    expect(templates.map((t) => t.key)).toEqual(['DOC_PASS', 'DOC_FAIL', 'FINAL_PASS', 'FINAL_FAIL'])
    expect(variables).toHaveLength(7)
    expect(templates.find((t) => t.key === 'FINAL_PASS')!.bodyMarkdown).toMatch(/Google 계정을 연결/)
    const e = await rejects(recruit.saveMailTemplate('DOC_FAIL', { subject: '안내', bodyMarkdown: '{{interviewAt}}' }))
    expect(e.code).toBe('VALIDATION')
    expect(e.message).toBe('사용할 수 없는 변수가 있습니다: {{interviewAt}}')
    expect(await recruit.saveMailTemplate('DOC_FAIL', { subject: '안내', bodyMarkdown: '{{name}}님' })).toEqual({ key: 'DOC_FAIL', version: 2 })
    expect((await recruit.listMailTemplates()).templates.find((t) => t.key === 'DOC_FAIL')).toMatchObject({ subject: '안내', version: 2 })
    expect((await recruit.sendMailTemplateTest('DOC_PASS')).sentTo).toMatch(/^.{2}\*\*\*@/)
  })

  it('미리보기: 전형 미확정이면 409, 서류는 이미 보낸 23명 제외 · 실패한 2명만 대상, 첫 대상 이름으로 미리보기', async () => {
    const { recruit } = await signedIn()
    expect((await rejects(recruit.previewResultMails('rct_4', { stage: 'FINAL', targets: 'ALL' }))).message).toMatch(/확정/)
    const p = await recruit.previewResultMails('rct_4', { stage: 'DOCUMENT', targets: 'ALL' })
    expect(p.counts).toEqual({ DOC_PASS: 1, DOC_FAIL: 1 })
    expect(p.excluded).toHaveLength(23)
    expect(p.excluded.every((x) => x.reason === 'ALREADY_SENT')).toBe(true)
    expect(p.previews.map((x) => x.templateKey)).toEqual(['DOC_PASS', 'DOC_FAIL'])
    expect(p.previews[0].subject).toContain(p.previews[0].sampleName)
    expect(p.previews[0].body).not.toMatch(/\{\{/)
    expect(p.quotaWarning).toBeNull()
  })

  it('발송: 한 사람씩 처리, 성공은 결과 고정 · 실패는 사유. 실패한 사람만 재발송하면 일시 오류는 성공', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const { recruit } = await signedIn()
    const started = await recruit.sendResultMails('rct_4', { stage: 'DOCUMENT', targets: 'ALL' })
    expect(started).toMatchObject({ total: 2, excluded: 23 })
    expect((await recruit.getMailJob(started.jobId)).status).toBe('RUNNING')
    flush()
    const done = await recruit.getMailJob(started.jobId)
    expect(done).toMatchObject({ status: 'DONE', attempt: 1, total: 2, sent: 0, failed: 2 })
    expect(done.failures.map((f) => f.error).sort()).toEqual(['INVALID_EMAIL', 'SEND_FAILED'])
    const busy = done.failures.find((f) => f.error === 'SEND_FAILED')!
    const bounce = done.failures.find((f) => f.error === 'INVALID_EMAIL')!

    const r = await recruit.resendMailJob(started.jobId, [busy.aid, 'none'])
    expect(r).toEqual({ jobId: started.jobId, attempt: 2, requeued: 1, skipped: [{ aid: 'none', reason: 'NOT_IN_JOB' }] })
    flush()
    const after = await recruit.getMailJob(started.jobId)
    expect(after).toMatchObject({ attempt: 2, sent: 1, failed: 1 })
    const a = await recruit.getApplication(busy.aid)
    expect(a.stages.DOCUMENT).toMatchObject({ mailStatus: 'SENT', resultFixed: true })
    expect(a.history[0]).toMatchObject({ action: '서류 결과 메일 발송 완료', actorName: '시스템' })
    expect((await recruit.resendMailJob(started.jobId, [busy.aid])).skipped).toEqual([{ aid: busy.aid, reason: 'ALREADY_SENT' }])

    // 주소를 고치면 새 주소로 (상세에서 한 명만 다시 보내기 = 새 발송 작업)
    await recruit.updateApplicantEmail(bounce.aid, 'fixed07@example.com')
    const one = await recruit.sendResultMails('rct_4', { stage: 'DOCUMENT', targets: [bounce.aid] })
    flush()
    expect(await recruit.getMailJob(one.jobId)).toMatchObject({ sent: 1, failed: 0 })
    expect((await recruit.getApplication(bounce.aid)).stages.DOCUMENT.resultFixed).toBe(true)
    expect((await rejects(recruit.sendResultMails('rct_4', { stage: 'DOCUMENT', targets: 'ALL' }))).message).toMatch(/보낼 지원자가 없/)
  })

  it('최종 결과: 면접 전형을 확정해도 최종 합격자가 회원 등록 전이면 409', async () => {
    const { recruit } = await signedIn()
    const pend = (await recruit.listApplications('rct_4', { stage: 'INTERVIEW', result: 'PENDING', pageSize: 100 })).items
    await recruit.changeResults('rct_4', 'INTERVIEW', pend.map((r) => ({ aid: r.aid, result: 'FAIL' as const })))
    await recruit.setStageLock('rct_4', 'INTERVIEW', { locked: true })
    expect((await rejects(recruit.previewResultMails('rct_4', { stage: 'FINAL', targets: 'ALL' }))).message).toMatch(/회원으로 먼저 등록/)
    const fails = (await recruit.listApplications('rct_4', { stage: 'INTERVIEW', result: 'FAIL', pageSize: 100 })).items
    const p = await recruit.previewResultMails('rct_4', { stage: 'FINAL', targets: fails.map((r) => r.aid) })
    expect(p.counts).toEqual({ FINAL_FAIL: fails.length })
  })

  it('없는 작업은 404', async () => {
    const { recruit } = await signedIn()
    expect((await rejects(recruit.getMailJob('mj_none'))).code).toBe('NOT_FOUND')
    expect((await rejects(recruit.resendMailJob('mj_none'))).code).toBe('NOT_FOUND')
  })
})
