import { describe, expect, it, vi } from 'vitest'
import { createHttpRecruitRepository } from './httpRepository'
import { UNLOCKED } from './rounds'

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
  return { calls, onChange, repo: createHttpRecruitRepository({ fetcher, getAccessToken: () => 't', onChange, applicants: true }) }
}
const ok = (data: unknown): [number, unknown] => [200, { success: true, data }]
const fail = (status: number, code: string, message = '서버의 짧은 말'): [number, unknown] => [status, { success: false, code, message }]
const BASE = '/api/v1/admin'
const LIST = `${BASE}/recruitments/rct_5/applications`

const row = { aid: 'a_1', name: '예시 지원자 01', maskedStudentId: '2026****01', major: '컴퓨터AI학부', track: 'BE', submittedAt: '2027-02-25T14:10:00+09:00', aiScore: 66.6, scoringStatus: 'DONE', stage: 'DOCUMENT', result: 'PENDING', resultFixed: false, interviewAt: null, mailStatus: 'NOT_SENT' }
const summary = { total: 11, pass: 4, fail: 1, pending: 6 }
const listOf = (page: number, more = {}) => ok({ applications: page > 2 ? [] : [row], pagination: { page, pageSize: 10, totalCount: 11, totalPages: 2 }, summary, ...more })

/** 명세(API-RCT-016) 예시의 모양 + 화면에 꼭 필요한 rid */
const detail = {
  aid: 'a_1',
  rid: 'rct_5',
  applicant: { name: '예시 지원자 01', studentId: '2026000001', major: '컴퓨터AI학부', email: 'applicant01@example.com', phone: '010-0000-0000' },
  track: 'BE',
  submittedAt: '2027-02-25T14:10:00+09:00',
  answers: [{ questionId: 'q1', title: '지원 동기', type: 'LONG_TEXT', value: '답변' }],
  scoring: { status: 'DONE', criteriaVersion: 2, totalScore: 66.6, items: [{ itemId: 'm', name: '지원 동기', level: 4, weight: 33, score: 26.4, reason: '근거' }], model: 'gemini-flash', scoredAt: '2027-02-25T14:12:00+09:00' },
  stages: { DOCUMENT: { result: 'PASS', resultFixed: true, mailStatus: 'SENT' }, INTERVIEW: { result: 'PENDING', resultFixed: false, interviewAt: '2027-03-10T14:00:00+09:00', location: '신공학관 3층' } },
  reviews: [{ reviewerName: '운영진B', memo: '의견', manualScore: 80, updatedAt: '2027-02-26T10:00:00+09:00' }],
  history: [{ action: 'RESULT_CHANGED', before: 'PENDING', after: 'PASS', actorName: '운영진B', at: '2027-03-01T20:00:00+09:00' }],
}
const criteria = ok({ version: 3, items: [], updatedBy: null, updatedAt: null })
const getDetail = (data: unknown) => fakeServer({ [`GET ${BASE}/applications/a_1`]: ok(data), [`GET ${BASE}/recruitments/rct_5/criteria`]: criteria }).repo.getApplication('a_1')

describe('지원자 http 저장소 (VITE_ADMIN_APPLICANTS=live)', () => {
  it('목록: 조건을 주소로 보내고 화면의 쪽 모양으로 바꾼다. 이름순은 오름차순', async () => {
    const url = `${LIST}?track=BE&stage=INTERVIEW&result=PENDING&keyword=%EC%98%88%EC%8B%9C&sort=name&order=asc&page=1&pageSize=10`
    const { repo } = fakeServer({ [`GET ${url}`]: listOf(1) })
    const page = await repo.listApplications('rct_5', { track: 'BE', stage: 'INTERVIEW', result: 'PENDING', keyword: ' 예시 ', sort: 'name' })
    expect(page).toEqual({ items: [row], total: 11, page: 1, pageSize: 10, totalPages: 2, summary, lock: UNLOCKED })
  })

  it('목록: 서버가 확정 상태를 주면 그대로, 줄어든 목록의 빈 쪽이면 마지막 쪽을 다시 받는다', async () => {
    const lock = { locked: true, lockedAt: '2027-03-07T18:00:00+09:00', lockedBy: '운영진A' }
    const at = (n: number) => `GET ${LIST}?stage=DOCUMENT&sort=submittedAt&order=desc&page=${n}&pageSize=10`
    const { repo, calls } = fakeServer({ [at(5)]: listOf(5, { lock }), [at(2)]: listOf(2, { lock }) })
    expect(await repo.listApplications('rct_5', { page: 5 })).toMatchObject({ page: 2, items: [row], lock })
    expect(calls).toHaveLength(2)
  })

  it('상세: 명세에 없는 값은 안전한 처음 값으로, 평가 기준 버전은 012 에서', async () => {
    expect(await getDetail(detail)).toMatchObject({
      rid: 'rct_5',
      criteriaVersion: 3,
      registered: false,
      locks: { DOCUMENT: UNLOCKED, INTERVIEW: UNLOCKED },
      stages: { DOCUMENT: { mailStatus: 'SENT' }, INTERVIEW: { interviewAt: '2027-03-10T14:00:00+09:00', location: '신공학관 3층', mailStatus: 'NOT_SENT', durationMin: null, interviewers: [] } },
      scoring: { totalScore: 66.6, failReason: null, instructionIgnored: false },
      reviews: [{ reviewerId: null, reviewerName: '운영진B', manualScore: 80 }],
    })
  })

  it('상세: 서버가 더 주는 값은 그대로 쓴다. 실패 사유 코드는 화면 문장으로', async () => {
    const locks = { DOCUMENT: { locked: true, lockedAt: '2027-03-07T18:00:00+09:00', lockedBy: '운영진A' }, INTERVIEW: null }
    const got = await getDetail({
      ...detail,
      registered: true,
      locks,
      scoring: { status: 'FAILED', criteriaVersion: 2, totalScore: null, items: [], error: 'SCORING_TIMEOUT', instructionIgnored: true },
      stages: { ...detail.stages, INTERVIEW: { ...detail.stages.INTERVIEW, mailStatus: 'FAILED', durationMin: 20, interviewers: ['usr_2'] } },
      reviews: [{ ...detail.reviews[0], reviewerId: 'usr_2' }],
    })
    expect(got).toMatchObject({
      registered: true,
      locks: { DOCUMENT: locks.DOCUMENT, INTERVIEW: UNLOCKED },
      scoring: { failReason: 'AI가 시간 안에 응답하지 않았습니다.', instructionIgnored: true, model: null, scoredAt: null },
      stages: { INTERVIEW: { mailStatus: 'FAILED', durationMin: 20, interviewers: ['usr_2'] } },
      reviews: [{ reviewerId: 'usr_2' }],
    })
    // 모르는 실패 코드는 적지 않는다
    expect((await getDetail({ ...detail, scoring: { ...detail.scoring, status: 'FAILED', error: 'SOMETHING_NEW' } })).scoring.failReason).toBeNull()
  })

  it('상세: 여러 개 고른 답(values)은 한 줄로, 답이 없으면 빈 글자', async () => {
    const answers = [
      { questionId: 'q1', title: '가능한 요일', type: 'MULTI_CHOICE', values: ['월', '수'] },
      { questionId: 'q2', title: '링크', type: 'URL', value: null },
    ]
    expect((await getDetail({ ...detail, answers })).answers.map((a) => a.value)).toEqual(['월, 수', ''])
  })

  it('상세: 회차를 주지 않으면 심사할 수 없으므로 NOT_READY, 없는 지원서면 NOT_FOUND', async () => {
    await expect(getDetail({ ...detail, rid: undefined })).rejects.toMatchObject({ code: 'NOT_READY' })
    await expect(fakeServer({}).repo.getApplication('a_1')).rejects.toMatchObject({ code: 'NOT_FOUND', message: '지원서를 찾을 수 없습니다. 삭제되었을 수 있습니다.' })
  })

  it('심사: 주소와 본문이 명세대로이고, 성공하면 onChange', async () => {
    const { repo, calls, onChange } = fakeServer({
      [`PATCH ${BASE}/applications/a_1/review`]: ok({ aid: 'a_1', updatedAt: 'x' }),
      [`PATCH ${BASE}/recruitments/rct_5/results`]: ok({ updated: ['a_1'], skipped: [], summary }),
      [`PUT ${BASE}/recruitments/rct_5/stages/DOCUMENT/lock`]: ok({ stage: 'DOCUMENT', locked: true, lockedAt: 'x', lockedBy: '운영진A' }),
      [`PUT ${BASE}/applications/a_1/interview`]: ok({ aid: 'a_1', interviewAt: 'x', noticeRequired: false }),
      [`POST ${BASE}/applications/a_1/rescore`]: ok({ aid: 'a_1', scoringStatus: 'PENDING', criteriaVersion: 3 }),
      [`PATCH ${BASE}/applications/a_1/applicant-email`]: ok({ aid: 'a_1', email: 'new@example.com', updatedAt: 'x' }),
      [`POST ${BASE}/recruitments/rct_5/members`]: ok({ cohort: 5, counts: { created: 1, alreadyMember: 0, invitationFailed: 0, failed: 0 }, items: [] }),
      [`DELETE ${BASE}/applications/a_1`]: ok(null),
    })
    const slot = { startAt: '2027-03-10T14:00:00+09:00', durationMin: 30, location: '신공학관', interviewers: ['usr_2'] }
    await repo.saveReview('a_1', { memo: '의견', manualScore: null })
    await repo.changeResults('rct_5', 'DOCUMENT', [{ aid: 'a_1', result: 'PASS' }])
    await repo.setStageLock('rct_5', 'DOCUMENT', { locked: true })
    await repo.setStageLock('rct_5', 'DOCUMENT', { locked: false, reason: ' 결과를 잘못 정함 ' })
    await repo.setInterview('a_1', slot)
    await repo.rescoreApplication('a_1')
    await repo.updateApplicantEmail('a_1', 'new@example.com')
    await repo.registerMembers('rct_5', 'ALL_FINAL_PASS')
    await repo.deleteApplication('a_1', ' 중복 지원 ')
    expect(calls.map((c) => c.body)).toEqual([
      { memo: '의견', manualScore: null },
      { stage: 'DOCUMENT', changes: [{ aid: 'a_1', result: 'PASS' }] },
      { locked: true },
      { locked: false, reason: '결과를 잘못 정함' },
      slot,
      undefined,
      { email: 'new@example.com' },
      { aids: 'ALL_FINAL_PASS' },
      { reason: '중복 지원' },
    ])
    expect(onChange).toHaveBeenCalledTimes(9)
  })

  it('같은 오류 코드도 하는 일에 맞는 문장으로, 입력칸이 있으면 그 칸에', async () => {
    const { repo, onChange } = fakeServer({
      [`PATCH ${BASE}/recruitments/rct_5/results`]: fail(409, 'STAGE_CONFIRMED'),
      [`POST ${BASE}/applications/a_1/rescore`]: fail(409, 'STAGE_CONFIRMED'),
      [`PUT ${BASE}/recruitments/rct_5/stages/DOCUMENT/lock`]: fail(409, 'RESULTS_INCOMPLETE'),
      [`PUT ${BASE}/applications/a_1/interview`]: fail(409, 'SLOT_CONFLICT'),
      [`PATCH ${BASE}/applications/a_1/applicant-email`]: fail(409, 'APPLICATION_DUPLICATED'),
      [`DELETE ${BASE}/applications/a_1`]: fail(409, 'ALREADY_REGISTERED'),
    })
    await expect(repo.changeResults('rct_5', 'DOCUMENT', [])).rejects.toMatchObject({ code: 'CONFLICT', message: '확정한 결과라 바꿀 수 없습니다. 먼저 확정을 해제해 주세요.' })
    await expect(repo.rescoreApplication('a_1')).rejects.toMatchObject({ message: '서류 결과를 확정해 다시 채점할 수 없습니다.' })
    await expect(repo.setStageLock('rct_5', 'DOCUMENT', { locked: true })).rejects.toMatchObject({ message: '결과가 미정인 지원자가 남아 있습니다. 모두 정한 뒤 확정해 주세요.' })
    await expect(repo.setInterview('a_1', { startAt: 'x', durationMin: 30, location: '', interviewers: [] })).rejects.toMatchObject({ fields: { interviewers: expect.stringContaining('겹칩니다') } })
    await expect(repo.updateApplicantEmail('a_1', 'a@b.c')).rejects.toMatchObject({ fields: { email: expect.stringContaining('다른 지원자') } })
    await expect(repo.deleteApplication('a_1', '중복')).rejects.toMatchObject({ message: '회원으로 등록한 지원자의 지원서는 삭제할 수 없습니다.' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('메일은 따로 켠다: 지원자만 켜면 NOT_READY', async () => {
    const { repo, calls } = fakeServer({})
    await expect(repo.previewResultMails('rct_5', { stage: 'DOCUMENT', targets: 'ALL' })).rejects.toMatchObject({ code: 'NOT_READY' })
    expect(calls).toHaveLength(0)
  })
})
