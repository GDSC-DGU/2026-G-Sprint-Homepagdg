import type { AuthSession, AuthUser, Invitee, MemberRole } from './types'

/** 로그인 끝나기 이만큼 전에 '5분 뒤 자동으로 로그아웃됩니다.'를 띄운다 (F-AUTH-001 규칙 5: 55분) */
export const WARN_BEFORE_MS = 5 * 60_000
/** access token 이 끝나기 이만큼 전에 새로 받는다 (요청 도중에 끝나지 않게) */
export const REFRESH_EARLY_MS = 60_000

const ROLES: readonly MemberRole[] = ['ADMIN', 'GENERAL']

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

function toUser(v: unknown): AuthUser | null {
  if (!isRecord(v)) return null
  const { userId, name, role } = v
  if (typeof userId !== 'string' || !userId || typeof name !== 'string' || !ROLES.includes(role as MemberRole)) return null
  return { userId, name, role: role as MemberRole }
}

/**
 * 로그인 · 갱신 응답 → AuthSession. 모양이 다르면 null (화면에서 '일시적인 오류'로 처리).
 * { success: true, data: { accessToken, tokenType: 'Bearer', expiresIn(초), sessionExpiresAt(ISO), user } }
 * access token 은 로그인 최종 만료를 넘지 않는다 (서버가 expiresIn 을 줄여 주지만 한 번 더 막는다).
 */
export function parseSession(body: unknown, now: number): AuthSession | null {
  if (!isRecord(body) || body.success !== true || !isRecord(body.data)) return null
  const { accessToken, tokenType, expiresIn, sessionExpiresAt, user } = body.data
  const end = typeof sessionExpiresAt === 'string' ? Date.parse(sessionExpiresAt) : NaN
  const u = toUser(user)
  if (typeof accessToken !== 'string' || !accessToken || (tokenType !== undefined && tokenType !== 'Bearer')) return null
  if (typeof expiresIn !== 'number' || !(expiresIn > 0) || !Number.isFinite(end) || !u) return null
  return { accessToken, accessExpiresAt: Math.min(now + expiresIn * 1000, end), sessionExpiresAt: end, user: u }
}

/** 초대 링크 확인 응답 → Invitee. 모양이 다르면 null */
export function parseInvitee(body: unknown): Invitee | null {
  if (!isRecord(body) || body.success !== true || !isRecord(body.data)) return null
  const { name, maskedStudentId } = body.data
  return typeof name === 'string' && name && typeof maskedStudentId === 'string' ? { name, maskedStudentId } : null
}

/**
 * 지금부터 몇 밀리초 뒤에 무엇을 할지.
 * - refreshIn: access token 을 새로 받을 때 (로그인 끝까지 지금 token 으로 버티면 null)
 * - warnIn: 5분 뒤 로그아웃된다는 예고 (이미 지났으면 0)
 * - endIn: 로그아웃 (이미 지났으면 0)
 */
export function sessionTimers(s: Pick<AuthSession, 'accessExpiresAt' | 'sessionExpiresAt'>, now: number) {
  const endIn = Math.max(0, s.sessionExpiresAt - now)
  const warnIn = Math.max(0, s.sessionExpiresAt - WARN_BEFORE_MS - now)
  const needsRefresh = s.accessExpiresAt < s.sessionExpiresAt
  const refreshIn = needsRefresh ? Math.max(0, s.accessExpiresAt - REFRESH_EARLY_MS - now) : null
  return { refreshIn, warnIn, endIn }
}

/** 둘 중 더 늦게 끝나는(새로 받은) 로그인 정보 */
export const newerSession = (a: AuthSession | null, b: AuthSession): AuthSession => (a && a.accessExpiresAt > b.accessExpiresAt ? a : b)

/**
 * 로그인 뒤 돌아갈 주소: 이 사이트 안의 주소만 (바깥 주소 · //host · 로그인 화면 자신은 홈으로).
 * 초대 화면(/invite)도 홈으로: 주소 뒤의 초대 토큰이 ?next= 에 옮겨 적히지 않게.
 * 관리자 주소(/admin…)도 된다: 로그인하고 관리자 화면으로 돌아간다.
 */
export function safeNextPath(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/'
  if (/^\/(login|invite)(\/|\?|#|$)/.test(raw)) return '/'
  return raw
}

/** 로그인 화면 주소. 보던 페이지(next)로 돌아오게 붙인다 (홈이면 생략) */
export function loginPath(next = '/', extra: Record<string, string> = {}): string {
  const q = new URLSearchParams()
  const target = safeNextPath(next)
  if (target !== '/') q.set('next', target)
  for (const [k, v] of Object.entries(extra)) q.set(k, v)
  const qs = q.toString()
  return qs ? `/login?${qs}` : '/login'
}

/** 로그인 화면의 상황 (제목과 안내가 바뀐다: content/login.ts) */
export type LoginView = 'signin' | 'expired' | 'notLinked' | 'inactive' | 'done' | 'inApp'

/** 개발 화면의 '개발' 상자에서 바꿔 볼 수 있는 상황 */
export const LOGIN_VIEWS: readonly { id: Exclude<LoginView, 'signin'>; label: string }[] = [
  { id: 'expired', label: '1시간이 지남' },
  { id: 'notLinked', label: '연결 안 된 계정' },
  { id: 'inactive', label: '비활성화된 계정' },
  { id: 'done', label: '새 탭에서 로그인함' },
  { id: 'inApp', label: '앱 안 브라우저' },
]
export const readLoginView = (v: string | null, allowed: boolean): LoginView | null => (allowed ? (LOGIN_VIEWS.find((x) => x.id === v)?.id ?? null) : null)

/** 지금 상황 하나. code 는 방금 실패한 로그인의 서버 오류 코드 */
export function loginView({ code, done, inApp, expired }: { code: string | null; done: boolean; inApp: boolean; expired: boolean }): LoginView {
  if (done) return 'done'
  if (inApp) return 'inApp'
  if (code === 'GOOGLE_ACCOUNT_NOT_LINKED') return 'notLinked'
  if (code === 'USER_INACTIVE') return 'inactive'
  return expired ? 'expired' : 'signin'
}
