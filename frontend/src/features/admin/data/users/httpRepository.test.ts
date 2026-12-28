import { describe, expect, it, vi } from 'vitest'
import { AdminRepoError } from '../common/errors'
import { createHttpUsersRepository, readableContent } from './httpRepository'
import { everyUser, listUsers } from './linkFilter'
import type { UserRow } from './types'

const BASE = '/api/v1/admin'
type Reply = [number, unknown]
const ok = (data: unknown, status = 200): Reply => [status, { success: true, data }]
const fail = (status: number, code: string, message = '서버의 짧은 말'): Reply => [status, { success: false, code, message }]

/** 서버 흉내. reply 가 없으면 users 로 AUTH-008 목록을 흉내 낸다 (검색은 이름만) */
function server({ users = [], reply }: { users?: UserRow[]; reply?: (method: string, path: string, body: unknown) => Reply | undefined } = {}) {
  const calls: { method: string; path: string; auth?: string; body?: unknown }[] = []
  const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const url = new URL(String(input), 'https://gdg.example')
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ method, path: `${url.pathname}${url.search}`.replace(BASE, ''), auth: ((init?.headers ?? {}) as Record<string, string>).Authorization, ...(body !== undefined && { body }) })
    let r = reply?.(method, `${url.pathname}${url.search}`.replace(BASE, ''), body)
    if (!r && method === 'GET' && url.pathname === `${BASE}/users`) {
      const q = url.searchParams
      const [page, size] = [Number(q.get('page')), Number(q.get('pageSize'))]
      const found = users.filter((u) => (!q.get('role') || u.role === q.get('role')) && u.name.includes(q.get('keyword') ?? ''))
      r = ok({ users: found.slice((page - 1) * size, page * size), pagination: { page, pageSize: size, totalCount: found.length, totalPages: Math.ceil(found.length / size) } })
    }
    const [status, json] = r ?? fail(404, 'NOT_FOUND')
    return new Response(JSON.stringify(json), { status })
  }) as unknown as typeof fetch
  const onChange = vi.fn()
  return { calls, onChange, repo: createHttpUsersRepository({ fetcher, getAccessToken: () => 'token-1', onChange }) }
}
const user = (n: number, x: Partial<UserRow> = {}): UserRow => ({ userId: `usr_${n}`, name: `예시 멤버 ${n}`, maskedStudentId: '2026****01', email: `m${n}@example.com`, googleEmail: `m${n}@gmail.example.com`, role: 'GENERAL', cohort: 4, isActive: true, googleConnected: true, ...x })
const rejects = async (p: Promise<unknown>) => {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  )
  expect(e).toBeInstanceOf(AdminRepoError)
  return e as AdminRepoError
}

describe('사용자 http 저장소 (VITE_ADMIN_USERS=live)', () => {
  it('목록 (AUTH-008): 고른 조건만 보내고, 쪽 정보를 화면 모양으로 바꾼다', async () => {
    const { repo, calls } = server({ users: [user(1), user(2, { role: 'ADMIN' })] })
    expect(await repo.list({ role: 'ADMIN', keyword: ' 예시 ', page: 1, pageSize: 10 })).toMatchObject({ total: 1, page: 1, pageSize: 10, totalPages: 1, items: [{ userId: 'usr_2' }] })
    expect(calls[0]).toEqual({ method: 'GET', path: `/users?role=ADMIN&keyword=${new URLSearchParams({ k: '예시' }).toString().slice(2)}&pageSize=10&page=1`, auth: 'Bearer token-1' })
    await repo.list({})
    expect(calls[1].path).toBe('/users?pageSize=20&page=1')
  })

  it('DB 에 직접 넣은 계정의 빈 이메일과 학번은 빈 글자로, 빈 기수는 null 로 받는다', async () => {
    const { repo } = server({ reply: () => ok({ users: [{ ...user(1), email: null, maskedStudentId: null, cohort: null }], pagination: { page: 1, pageSize: 20, totalCount: 1, totalPages: 1 } }) })
    expect((await repo.list({})).items).toEqual([user(1, { email: '', maskedStudentId: '', cohort: null })])
  })

  it('아무도 없으면 1쪽, 줄어든 목록의 뒤쪽을 열면 마지막 쪽을 다시 받는다', async () => {
    const empty = server()
    expect(await empty.repo.list({ page: 3 })).toMatchObject({ items: [], total: 0, page: 1, totalPages: 1 })
    const { repo, calls } = server({ users: Array.from({ length: 12 }, (_, i) => user(i)) })
    expect(await repo.list({ page: 5, pageSize: 10 })).toMatchObject({ page: 2, total: 12, items: [{ userId: 'usr_10' }, { userId: 'usr_11' }] })
    expect(calls).toHaveLength(2)
  })

  it('탭 인원: 목록을 1명씩만 받아 전체 개수로 센다', async () => {
    const { repo, calls } = server({ users: [user(1), user(2), user(3, { role: 'ADMIN' })] })
    expect(await repo.counts()).toEqual({ all: 3, ADMIN: 1, GENERAL: 2 })
    expect(calls.map((c) => c.path).sort()).toEqual(['/users?pageSize=1&page=1', '/users?role=ADMIN&pageSize=1&page=1'])
  })

  it('연결 상태로 거르기는 100명씩 모두 받아서 한다', async () => {
    const { repo, calls } = server({ users: Array.from({ length: 130 }, (_, i) => user(i, i % 13 === 0 ? { googleConnected: false, googleEmail: null } : {})) })
    expect(await everyUser(repo, 'pending', {})).toHaveLength(10)
    expect(calls.map((c) => c.path)).toEqual(['/users?pageSize=100&page=1', '/users?pageSize=100&page=2'])
    expect(await listUsers(repo, 'pending', { page: 2, pageSize: 6 })).toMatchObject({ total: 10, page: 2, totalPages: 2 })
  })

  it('한 사람 · 추가 · 수정 · 상태 · 재발송 · 연결 해제: 명세의 주소와 본문으로 보내고, 바꾼 뒤에만 다시 받게 한다', async () => {
    const detail = { userId: 'usr_1', name: '예시 멤버 1', studentId: '2026000001', email: 'm1@example.com', googleEmail: null, role: 'GENERAL', cohort: 4, isActive: true, googleConnected: false }
    const { repo, calls, onChange } = server({
      reply: (method, path) => {
        if (method === 'GET') return ok({ user: detail })
        if (method === 'POST' && path === '/users') return ok({ userId: 'usr_9', invitationEmailSent: false }, 201)
        return ok(method === 'DELETE' ? { invitationEmailSent: true } : null)
      },
    })
    expect(await repo.get('usr/1')).toEqual(detail)
    expect(onChange).not.toHaveBeenCalled()
    expect(await repo.create({ name: ' 예시 멤버 9 ', studentId: '2026000009', email: ' m9@example.com ', role: 'GENERAL', cohort: 5 })).toEqual({ userId: 'usr_9', invitationEmailSent: false })
    expect(await repo.update('usr_1', { cohort: 5 })).toBeUndefined()
    await repo.setActive(['usr_1', 'usr_2'], false)
    await repo.resendInvitation('usr_1')
    expect(await repo.unlinkGoogle('usr_1')).toEqual({ invitationEmailSent: true })
    expect(calls.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['GET', '/users/usr%2F1', undefined],
      ['POST', '/users', { name: '예시 멤버 9', studentId: '2026000009', email: 'm9@example.com', role: 'GENERAL', cohort: 5 }],
      ['PATCH', '/users/usr_1', { cohort: 5 }],
      ['PATCH', '/users/status', { userIds: ['usr_1', 'usr_2'], isActive: false }],
      ['POST', '/users/usr_1/invitations', undefined],
      ['DELETE', '/users/usr_1/google-account', undefined],
    ])
    expect(onChange).toHaveBeenCalledTimes(5)
  })

  it('실패: 아는 코드는 화면 문장으로, 중복은 그 칸 아래에', async () => {
    const at = async (r: Reply) => rejects(server({ reply: () => r }).repo.update('usr_1', { name: 'x' }))
    expect(await at(fail(409, 'STUDENT_ID_ALREADY_EXISTS'))).toMatchObject({ code: 'CONFLICT', fields: { studentId: '이미 등록된 학번입니다.' } })
    expect(await at(fail(409, 'EMAIL_ALREADY_EXISTS'))).toMatchObject({ code: 'CONFLICT', fields: { email: '이미 등록된 이메일입니다.' } })
    expect(await at(fail(409, 'LAST_ACTIVE_ADMIN'))).toMatchObject({ code: 'CONFLICT', message: '활성 상태인 운영진이 한 명 이상 있어야 합니다.', fields: undefined })
    expect(await at(fail(403, 'SELF_DEACTIVATION_NOT_ALLOWED'))).toMatchObject({ code: 'FORBIDDEN', message: '내 계정은 비활성화할 수 없습니다.' })
    expect(await at(fail(404, 'USER_NOT_FOUND'))).toMatchObject({ code: 'NOT_FOUND', message: '사용자를 찾을 수 없습니다.' })
    expect(await at(fail(429, 'INVITATION_RESEND_TOO_SOON'))).toMatchObject({ code: 'RATE_LIMITED', message: '초대 메일은 1분에 한 번만 보낼 수 있습니다. 잠시 뒤 다시 보내 주세요.' })
    expect(await at(fail(502, 'MAIL_SEND_FAILED'))).toMatchObject({ code: 'MAIL_FAILED' })
    expect(await at(fail(401, 'AUTH_REQUIRED'))).toMatchObject({ code: 'UNAUTHORIZED', message: '로그인이 끝났습니다. 다시 로그인해 주세요.' })
    // 모르는 코드는 서버 문장 그대로
    expect(await at(fail(409, 'SOMETHING_NEW', '새 규칙입니다.'))).toMatchObject({ code: 'CONFLICT', message: '새 규칙입니다.' })
  })

  it('실패하면 다시 받지 않는다', async () => {
    const { repo, onChange } = server({ reply: () => fail(502, 'MAIL_SEND_FAILED') })
    await rejects(repo.resendInvitation('usr_1'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('변경 이력 (AUTH-013): 조건을 그대로 보내고, 내용의 유형 코드를 화면 말로 바꾼다', async () => {
    const log = { logId: 'log_1', createdAt: '2026-12-25T15:00:00+09:00', actor: { type: 'ADMIN', userId: 'usr_a', name: '운영진A' }, target: { userId: null, name: null }, type: 'ROLE_CHANGED', content: '관리 유형을 GENERAL에서 ADMIN으로 변경' }
    const { repo, calls } = server({ reply: () => ok({ logs: [log], pagination: { page: 1, pageSize: 20, totalCount: 1, totalPages: 1 } }) })
    const r = await repo.history({ type: 'ROLE_CHANGED', startDate: '2026-11-26', endDate: '2026-12-25' })
    expect(r).toMatchObject({ total: 1, pageSize: 20, items: [{ logId: 'log_1', content: '관리 유형을 일반 회원에서 운영진으로 변경' }] })
    expect(calls[0].path).toBe('/user-change-logs?type=ROLE_CHANGED&startDate=2026-11-26&endDate=2026-12-25&page=1')
    expect(readableContent('ADMIN에서 GENERAL로 변경')).toBe('운영진에서 일반 회원으로 변경')
    expect(readableContent('회원 계정을 비활성화함')).toBe('회원 계정을 비활성화함')
  })
})
