import { describe, expect, it, vi } from 'vitest'
import { AdminRepoError } from '../common/errors'
import { createHttpRecruitRepository, EMPTY_ROUND_CRITERIA, EMPTY_ROUND_FORM } from './httpRepository'

/** 서버 흉내: (메서드, 주소) → [상태, 본문]. 부른 요청을 calls 에 남긴다 */
function fakeServer(routes: Record<string, [number, unknown] | (() => [number, unknown])>) {
  const calls: { method: string; url: string; headers: Record<string, string>; body: unknown }[] = []
  const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ method, url: String(url), headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const route = routes[`${method} ${String(url)}`]
    if (!route) return new Response(JSON.stringify({ success: false, code: 'NOT_FOUND', message: '없는 주소' }), { status: 404 })
    const [status, body] = typeof route === 'function' ? route() : route
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as unknown as typeof fetch
  return { fetcher, calls }
}
const ok = (data: unknown): [number, unknown] => [200, { success: true, data }]
const fail = (status: number, code: string, message: string): [number, unknown] => [status, { success: false, code, message }]

const summary = { rid: 'rct_5', cohort: 5, title: '5기 멤버 모집', status: 'OPEN', applyStartAt: '2027-02-20T00:00:00+09:00', applyEndAt: '2027-03-05T23:59:59+09:00', applyState: 'OPEN', applicationCount: 12 }
const list = ok({ recruitments: [summary], pagination: { page: 1, pageSize: 100, totalCount: 1, totalPages: 1 } })
const BASE = '/api/v1/admin'

describe('관리자 모집 http 저장소 (VITE_ADMIN_RECRUIT=live)', () => {
  it('로그인한 운영진의 access token 을 Bearer 로 붙이고 data 만 돌려준다', async () => {
    const { fetcher, calls } = fakeServer({ [`GET ${BASE}/recruitments?page=1&pageSize=100`]: list })
    const repo = createHttpRecruitRepository({ fetcher, getAccessToken: () => 'token-1' })
    const page = await repo.listRecruitments()
    expect(calls[0].headers.Authorization).toBe('Bearer token-1')
    expect(page).toMatchObject({ total: 1, page: 1, pageSize: 100, totalPages: 1 })
    expect(page.items[0]).toMatchObject({ rid: 'rct_5', applicationCount: 12, closedManually: false, tracks: [], noticeMarkdown: '', created: null, updated: null })
  })

  it('로그인 전이면 Authorization 을 붙이지 않는다', async () => {
    const { fetcher, calls } = fakeServer({ [`GET ${BASE}/recruitments?page=1&pageSize=100`]: list })
    await createHttpRecruitRepository({ fetcher, getAccessToken: () => null }).listRecruitments()
    expect(calls[0].headers.Authorization).toBeUndefined()
  })

  it('수동 마감은 applyState 로 알아본다', async () => {
    const closed = ok({ recruitments: [{ ...summary, status: 'CLOSED', applyState: 'CLOSED_MANUALLY' }], pagination: { page: 1, pageSize: 100, totalCount: 1, totalPages: 1 } })
    const { fetcher } = fakeServer({ [`GET ${BASE}/recruitments?page=1&pageSize=100`]: closed })
    const page = await createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' }).listRecruitments()
    expect(page.items[0].closedManually).toBe(true)
  })

  it('008 로 받은 tracks · noticeMarkdown 은 006 목록에 없어도 남고, 006 의 지원자 수는 008 뒤에도 남는다', async () => {
    let tracks: string[] | undefined
    const { fetcher } = fakeServer({
      [`GET ${BASE}/recruitments?page=1&pageSize=100`]: list,
      [`PATCH ${BASE}/recruitments/rct_5`]: () => ok({ ...summary, applicationCount: undefined, title: '5기 모집', tracks: (tracks = ['FE', 'BE']), noticeMarkdown: '안내' }),
    })
    const repo = createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' })
    await repo.listRecruitments()
    const updated = await repo.updateRecruitment('rct_5', { title: '5기 모집' })
    expect(updated).toMatchObject({ title: '5기 모집', tracks, noticeMarkdown: '안내', applicationCount: 12 })
    const again = await repo.listRecruitments()
    expect(again.items[0]).toMatchObject({ tracks: ['FE', 'BE'], noticeMarkdown: '안내' })
  })

  it('아직 저장한 적 없는 지원폼 · 평가 기준(404)은 빈 값(version 0)으로', async () => {
    const { fetcher } = fakeServer({
      [`GET ${BASE}/recruitments/rct_5/form`]: fail(404, 'NOT_FOUND', '지원폼이 없습니다.'),
      [`GET ${BASE}/recruitments/rct_5/criteria`]: fail(404, 'NOT_FOUND', '평가 기준이 없습니다.'),
    })
    const repo = createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' })
    expect(await repo.getRoundForm('rct_5')).toEqual(EMPTY_ROUND_FORM)
    expect(await repo.getRoundCriteria('rct_5')).toEqual(EMPTY_ROUND_CRITERIA)
  })

  it('서버가 200 빈 폼을 줘도 그대로 받는다', async () => {
    const { fetcher } = fakeServer({ [`GET ${BASE}/recruitments/rct_5/form`]: ok(EMPTY_ROUND_FORM) })
    expect(await createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' }).getRoundForm('rct_5')).toEqual(EMPTY_ROUND_FORM)
  })

  it('지원폼 문항은 저장할 때와 같은 모양으로 (텍스트 문항의 빈 options · 빈 trackOnly 빼기)', async () => {
    const form = {
      version: 3,
      status: 'PUBLISHED',
      publishedVersion: 3,
      questions: [
        { questionId: 'q1', type: 'LONG_TEXT', title: '지원 동기', required: true, maxLength: 1000, options: [], trackOnly: [] },
        { questionId: 'q2', type: 'SINGLE_CHOICE', title: '참여 가능 시간', description: '하나만', required: false, options: ['평일', '주말'], trackOnly: ['BE'] },
      ],
      updatedBy: '운영진A',
      updatedAt: '2026-12-22T10:00:00+09:00',
    }
    const { fetcher } = fakeServer({ [`GET ${BASE}/recruitments/rct_5/form`]: ok(form) })
    const got = await createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' }).getRoundForm('rct_5')
    expect(got.questions).toEqual([
      { questionId: 'q1', type: 'LONG_TEXT', title: '지원 동기', required: true, maxLength: 1000 },
      { questionId: 'q2', type: 'SINGLE_CHOICE', title: '참여 가능 시간', description: '하나만', required: false, options: ['평일', '주말'], trackOnly: ['BE'] },
    ])
    expect(got).toMatchObject({ version: 3, status: 'PUBLISHED', publishedVersion: 3, updatedBy: '운영진A' })
  })

  it('저장 · 게시는 다듬은 문항 · 버전을 보내고, 성공하면 onChange', async () => {
    const onChange = vi.fn()
    const { fetcher, calls } = fakeServer({
      [`PUT ${BASE}/recruitments/rct_5/form`]: ok({ version: 4, status: 'DRAFT' }),
      [`POST ${BASE}/recruitments/rct_5/form/publish`]: ok({ publishedVersion: 4 }),
    })
    const repo = createHttpRecruitRepository({ fetcher, getAccessToken: () => 't', onChange })
    expect(await repo.saveRoundForm('rct_5', [{ questionId: 'q1', type: 'SHORT_TEXT', title: '  이름  ', description: ' ', required: true, options: ['x'], trackOnly: [] }])).toEqual({ version: 4, status: 'DRAFT' })
    expect(calls[0].body).toEqual({ questions: [{ questionId: 'q1', type: 'SHORT_TEXT', title: '이름', required: true }] })
    expect(await repo.publishRoundForm('rct_5', 4)).toEqual({ publishedVersion: 4 })
    expect(calls[1].body).toEqual({ version: 4 })
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('평가 기준 저장: needsRescore 가 null(집계 실패)이면 0', async () => {
    const { fetcher, calls } = fakeServer({ [`PUT ${BASE}/recruitments/rct_5/criteria`]: ok({ version: 2, needsRescore: null }) })
    const items = [{ itemId: 'c1', name: '동기', questionIds: ['q1'], guide: '구체적인가', weight: 100 }]
    expect(await createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' }).saveRoundCriteria('rct_5', items)).toEqual({ version: 2, needsRescore: 0 })
    expect(calls[0].body).toEqual({ items })
  })

  it('실패는 상태 코드 → AdminRepoError, 문장은 서버 것 그대로. onChange 는 부르지 않는다', async () => {
    const onChange = vi.fn()
    const { fetcher } = fakeServer({ [`POST ${BASE}/recruitments/rct_5/form/publish`]: fail(409, 'CRITERIA_NOT_READY', '평가 기준을 먼저 저장해주세요.') })
    const err = await createHttpRecruitRepository({ fetcher, getAccessToken: () => 't', onChange })
      .publishRoundForm('rct_5', 1)
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AdminRepoError)
    expect(err).toMatchObject({ code: 'CONFLICT', message: '평가 기준을 먼저 저장해주세요.', detail: { code: 'CRITERIA_NOT_READY', status: 409 } })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('404 가 아닌 조회 실패(권한 없음)는 빈 값으로 덮지 않는다', async () => {
    const { fetcher } = fakeServer({ [`GET ${BASE}/recruitments/rct_5/form`]: fail(403, 'FORBIDDEN', '권한이 없습니다.') })
    await expect(createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' }).getRoundForm('rct_5')).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('서버에 닿지 못하면 NETWORK, 본문을 못 읽으면 상태 코드로', async () => {
    const down = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    await expect(createHttpRecruitRepository({ fetcher: down, getAccessToken: () => 't' }).listRecruitments()).rejects.toMatchObject({ code: 'NETWORK' })
    const { fetcher } = fakeServer({ [`GET ${BASE}/recruitments?page=1&pageSize=100`]: [401, undefined] })
    await expect(createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' }).listRecruitments()).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('아직 서버에 없는 API 는 NOT_READY (지원서 · 메일)', async () => {
    const { fetcher, calls } = fakeServer({})
    const repo = createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' })
    await expect(repo.listApplications('rct_5', { page: 1 } as never)).rejects.toMatchObject({ code: 'NOT_READY' })
    await expect(repo.listMailTemplates()).rejects.toMatchObject({ code: 'NOT_READY' })
    expect(calls).toHaveLength(0)
  })

  it('회차 ID 는 주소에 넣을 때 인코딩한다', async () => {
    const { fetcher, calls } = fakeServer({})
    await createHttpRecruitRepository({ fetcher, getAccessToken: () => 't' })
      .getRoundCriteria('a/b')
      .catch(() => undefined)
    expect(calls[0].url).toBe(`${BASE}/recruitments/a%2Fb/criteria`)
  })
})
