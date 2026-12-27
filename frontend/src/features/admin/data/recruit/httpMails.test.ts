import { describe, expect, it, vi } from 'vitest'
import { createHttpRecruitRepository } from './httpRepository'

/** 서버 흉내: '메서드 주소' → [상태, 본문]. 부른 요청을 calls 에 남긴다 */
function fakeServer(routes: Record<string, [number, unknown]>) {
  const calls: { method: string; url: string; body: unknown }[] = []
  const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ method, url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const [status, body] = routes[`${method} ${String(url)}`] ?? [404, { success: false, code: 'NOT_FOUND', message: '없는 주소' }]
    return new Response(JSON.stringify(body), { status })
  }) as unknown as typeof fetch
  const onChange = vi.fn()
  return { calls, onChange, repo: createHttpRecruitRepository({ fetcher, getAccessToken: () => 't', onChange, mails: true }) }
}
const ok = (data: unknown, status = 200): [number, unknown] => [status, { success: true, data }]
const fail = (status: number, code: string): [number, unknown] => [status, { success: false, code, message: '서버의 짧은 말' }]
const BASE = '/api/v1/admin'
const MAILS = `${BASE}/recruitments/rct_5/mails`

describe('메일 http 저장소 (VITE_ADMIN_MAILS=live)', () => {
  it('문구: 서버가 주지 않은 종류는 빈 문구(version 0)로 채워 늘 네 개, 정해진 순서로', async () => {
    const saved = { key: 'FINAL_PASS', subject: '제목', bodyMarkdown: '본문', version: 4, updatedAt: '2027-02-20T10:00:00+09:00' }
    const { repo } = fakeServer({ [`GET ${BASE}/mail-templates`]: ok({ templates: [saved], variables: [{ key: 'name', label: '이름' }] }) })
    const { templates, variables } = await repo.listMailTemplates()
    expect(templates.map((t) => [t.key, t.version])).toEqual([['DOC_PASS', 0], ['DOC_FAIL', 0], ['FINAL_PASS', 4], ['FINAL_FAIL', 0]])
    expect(templates[2]).toEqual(saved)
    expect(templates[0]).toMatchObject({ subject: '', bodyMarkdown: '', updatedAt: null })
    expect(variables).toEqual([{ key: 'name', label: '이름' }])
  })

  it('문구 저장은 onChange, 시험 메일은 지원자 없이 보내고 onChange 를 부르지 않는다', async () => {
    const { repo, calls, onChange } = fakeServer({
      [`PUT ${BASE}/mail-templates/DOC_PASS`]: ok({ key: 'DOC_PASS', version: 5 }),
      [`POST ${BASE}/mail-templates/DOC_PASS/test`]: ok({ sentTo: 'ex***@example.com', sentAt: '2027-02-20T10:05:00+09:00' }),
    })
    expect(await repo.saveMailTemplate('DOC_PASS', { subject: '제목', bodyMarkdown: '본문' })).toEqual({ key: 'DOC_PASS', version: 5 })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect((await repo.sendMailTemplateTest('DOC_PASS')).sentTo).toBe('ex***@example.com')
    expect(calls.map((c) => c.body)).toEqual([{ subject: '제목', bodyMarkdown: '본문' }, {}])
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('미리보기는 dryRun: true, 발송은 dryRun: false. 한도 안내가 없으면 null', async () => {
    const preview = { counts: { DOC_PASS: 1 }, excluded: [{ aid: 'a_2', reason: 'RESULT_PENDING' }], previews: [{ templateKey: 'DOC_PASS', subject: '제목', body: '본문' }] }
    const first = fakeServer({ [`POST ${MAILS}`]: ok(preview) })
    expect(await first.repo.previewResultMails('rct_5', { stage: 'DOCUMENT', targets: 'ALL' })).toEqual({ ...preview, quotaWarning: null })
    expect(first.calls[0].body).toEqual({ stage: 'DOCUMENT', targets: 'ALL', dryRun: true })

    const second = fakeServer({ [`POST ${MAILS}`]: ok({ jobId: 'mj_1', total: 1, excluded: 1 }, 202) })
    expect(await second.repo.sendResultMails('rct_5', { stage: 'FINAL', targets: ['a_1'] })).toEqual({ jobId: 'mj_1', total: 1, excluded: 1 })
    expect(second.calls[0].body).toEqual({ stage: 'FINAL', targets: ['a_1'], dryRun: false })
  })

  it('진행 상황과 다시 보내기. 받을 사람을 주지 않으면 빈 본문(실패한 사람 모두)', async () => {
    const job = { jobId: 'mj_1', status: 'DONE', attempt: 1, total: 2, sent: 1, failed: 1, failures: [{ aid: 'a_2', name: '예시 지원자 02', error: 'INVALID_EMAIL' }] }
    const { repo, calls } = fakeServer({ [`GET ${BASE}/mail-jobs/mj_1`]: ok(job), [`POST ${BASE}/mail-jobs/mj_1/resend`]: ok({ jobId: 'mj_1', attempt: 2, requeued: 1, skipped: [] }, 202) })
    expect(await repo.getMailJob('mj_1')).toEqual(job)
    await repo.resendMailJob('mj_1', ['a_2'])
    await repo.resendMailJob('mj_1')
    expect(calls.slice(1).map((c) => c.body)).toEqual([{ aids: ['a_2'] }, {}])
  })

  it('실패는 화면 문장으로. 회원 등록 전이라는 코드는 남겨 화면이 알아본다', async () => {
    const { repo } = fakeServer({
      [`POST ${MAILS}`]: fail(409, 'MEMBERS_NOT_REGISTERED'),
      [`PUT ${BASE}/mail-templates/DOC_FAIL`]: fail(400, 'UNKNOWN_VARIABLE'),
      [`POST ${BASE}/mail-templates/DOC_FAIL/test`]: fail(502, 'MAIL_AUTH_FAILED'),
    })
    await expect(repo.previewResultMails('rct_5', { stage: 'FINAL', targets: 'ALL' })).rejects.toMatchObject({ code: 'CONFLICT', message: '최종 합격자를 회원으로 먼저 등록해 주세요.', detail: { code: 'MEMBERS_NOT_REGISTERED' } })
    await expect(repo.saveMailTemplate('DOC_FAIL', { subject: 'a', bodyMarkdown: 'b' })).rejects.toMatchObject({ message: expect.stringContaining('자동 입력 항목') })
    await expect(repo.sendMailTemplateTest('DOC_FAIL')).rejects.toMatchObject({ code: 'MAIL_FAILED', message: expect.stringContaining('Gmail 계정 연결이 끊겼습니다') })
    await expect(repo.sendMailTemplateTest('DOC_PASS')).rejects.toMatchObject({ code: 'NOT_FOUND', message: expect.stringContaining('먼저 저장해') })
    await expect(repo.getMailJob('mj_9')).rejects.toMatchObject({ code: 'NOT_FOUND', message: '발송 작업을 찾을 수 없습니다.' })
  })
})
