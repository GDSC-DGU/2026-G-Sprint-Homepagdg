import { describe, expect, it } from 'vitest'
import { AuthError, createExampleAuthApi, createHttpAuthApi, EXAMPLE_INVITE_TOKEN } from './authApi'
import { emailOfIdToken, INVITE_PREVIEWS, inviteTokenOf, inviteUrl, inviteView, readInvitePreview } from './invite'
import { loginPath, parseInvitee, safeNextPath } from './session'

const TOKEN = 'aB3-_x.Yz+/=9'

describe('초대 링크 주소 (API-AUTH-004: /invite#invitationToken=…)', () => {
  it('# 뒤에서 토큰을 읽는다', () => {
    expect(inviteTokenOf('#invitationToken=abc_DEF-123')).toBe('abc_DEF-123')
    expect(inviteTokenOf('')).toBeNull()
    expect(inviteTokenOf('#')).toBeNull()
    expect(inviteTokenOf('#main')).toBeNull()
    expect(inviteTokenOf('#invitationToken=')).toBeNull()
    expect(inviteTokenOf('#invitationToken=%20')).toBeNull()
  })
  it('다른 브라우저에 넘기는 주소는 다시 읽어도 같은 토큰이다', () => {
    const url = inviteUrl('https://gdg.example', TOKEN)
    expect(url).toMatch(/^https:\/\/gdg\.example\/invite#invitationToken=/)
    expect(inviteTokenOf(new URL(url).hash)).toBe(TOKEN)
  })
  it('로그인 주소의 ?next= 에 토큰이 옮겨 적히지 않는다', () => {
    expect(safeNextPath(`/invite#invitationToken=${TOKEN}`)).toBe('/')
    expect(loginPath(`/invite#invitationToken=${TOKEN}`)).toBe('/login')
    expect(safeNextPath('/invited')).toBe('/invited')
  })
})

describe('초대 화면의 상황 (inviteView)', () => {
  const base = { token: 't', inApp: false, checked: false, checkCode: null, linkCode: null, done: false }
  it('토큰이 없으면 링크부터, 앱 안 브라우저면 다른 브라우저로', () => {
    expect(inviteView({ ...base, token: null, inApp: true })).toBe('missing')
    expect(inviteView({ ...base, inApp: true })).toBe('inApp')
  })
  it('확인하는 중 → 연결 → 완료', () => {
    expect(inviteView(base)).toBe('checking')
    expect(inviteView({ ...base, checked: true })).toBe('ready')
    expect(inviteView({ ...base, checked: true, done: true })).toBe('done')
  })
  it('확인이 실패한 이유마다 다른 화면', () => {
    expect(inviteView({ ...base, checkCode: 'INVITATION_UNAVAILABLE' })).toBe('unavailable')
    expect(inviteView({ ...base, checkCode: 'VALIDATION_FAILED' })).toBe('unavailable')
    expect(inviteView({ ...base, checkCode: 'USER_INACTIVE' })).toBe('inactive')
    expect(inviteView({ ...base, checkCode: 'NETWORK' })).toBe('failed')
    expect(inviteView({ ...base, checkCode: 'HTTP_500' })).toBe('failed')
  })
  it('연결이 실패하면: 링크나 회원의 문제만 화면이 바뀌고 나머지는 그 자리에서 알린다', () => {
    const ready = { ...base, checked: true }
    expect(inviteView({ ...ready, linkCode: 'INVITATION_UNAVAILABLE' })).toBe('unavailable')
    expect(inviteView({ ...ready, linkCode: 'USER_INACTIVE' })).toBe('inactive')
    for (const linkCode of ['GOOGLE_ACCOUNT_ALREADY_LINKED', 'INVALID_GOOGLE_TOKEN', 'NETWORK', 'VALIDATION_FAILED']) expect(inviteView({ ...ready, linkCode }), linkCode).toBe('ready')
  })
  it("'개발' 상자는 개발 화면에서만", () => {
    for (const { id } of INVITE_PREVIEWS) expect(readInvitePreview(id, true)).toBe(id)
    expect(readInvitePreview('done', false)).toBeNull()
    expect(readInvitePreview('nope', true)).toBeNull()
  })
})

describe('연결한 계정 이메일', () => {
  const token = (payload: unknown) => `h.${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload)))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')}.s`
  it('Google ID 토큰에서 읽고, 못 읽으면 null', () => {
    expect(emailOfIdToken(token({ email: 'member01@gmail.example.com', name: '예시 멤버' }))).toBe('member01@gmail.example.com')
    expect(emailOfIdToken(token({ name: '예시 멤버' }))).toBeNull()
    expect(emailOfIdToken('')).toBeNull()
    expect(emailOfIdToken('a.b.c')).toBeNull()
  })
})

const T0 = Date.parse('2026-12-25T15:00:00+09:00')
const session = { success: true, data: { accessToken: 'access-1', tokenType: 'Bearer', expiresIn: 900, sessionExpiresAt: '2026-12-25T16:00:00+09:00', user: { userId: 'usr_001', name: '예시 멤버 01', role: 'GENERAL' } } }

function server(status: number, body: unknown) {
  const calls: { url: string; body: unknown }[] = []
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) })
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
  return { api: createHttpAuthApi('/api', fetcher, () => T0), calls }
}

describe('초대 링크 API', () => {
  it('확인: 토큰은 주소가 아니라 본문으로 보낸다 (API-AUTH-004)', async () => {
    const { api, calls } = server(200, { success: true, data: { name: '예시 멤버 01', maskedStudentId: '2026****01' } })
    expect(await api.verifyInvitation(TOKEN)).toEqual({ name: '예시 멤버 01', maskedStudentId: '2026****01' })
    expect(calls).toEqual([{ url: '/api/v1/auth/invitations/verify', body: { invitationToken: TOKEN } }])
  })
  it('확인 응답의 모양이 다르면 BAD_RESPONSE', async () => {
    expect(parseInvitee({ success: true, data: { name: '', maskedStudentId: '2026****01' } })).toBeNull()
    await expect(server(200, { success: true, data: {} }).api.verifyInvitation('t')).rejects.toMatchObject({ code: 'BAD_RESPONSE' })
  })
  it('연결: 초대 토큰과 Google ID 토큰을 보내고 바로 로그인한다 (API-AUTH-005)', async () => {
    const { api, calls } = server(200, session)
    expect((await api.acceptInvitation(TOKEN, 'google-id-token')).user.name).toBe('예시 멤버 01')
    expect(calls).toEqual([{ url: '/api/v1/auth/invitations/accept', body: { invitationToken: TOKEN, idToken: 'google-id-token' } }])
  })
  it('실패하면 서버 오류 코드를 그대로', async () => {
    const err = await server(409, { success: false, code: 'GOOGLE_ACCOUNT_ALREADY_LINKED', message: '이미 다른 계정에 연결된 Google 계정' }).api.acceptInvitation('t', 'g').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AuthError)
    expect(err).toMatchObject({ code: 'GOOGLE_ACCOUNT_ALREADY_LINKED', status: 409 })
    await expect(server(410, { success: false, code: 'INVITATION_UNAVAILABLE', message: '사용할 수 없는 초대 링크' }).api.verifyInvitation('t')).rejects.toMatchObject({ code: 'INVITATION_UNAVAILABLE' })
  })
  it('예시 화면: 예시 링크만 열리고, 연결하면 예시 회원으로 로그인한다', async () => {
    const api = createExampleAuthApi(null, () => T0)
    expect((await api.verifyInvitation(EXAMPLE_INVITE_TOKEN)).name).toBe('예시 멤버 01')
    expect((await api.acceptInvitation(EXAMPLE_INVITE_TOKEN, '')).user).toMatchObject({ name: '예시 멤버 01', role: 'GENERAL' })
    await expect(api.verifyInvitation('x')).rejects.toMatchObject({ code: 'INVITATION_UNAVAILABLE' })
  })
})
