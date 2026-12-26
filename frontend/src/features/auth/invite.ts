/**
 * 초대 링크로 Google 계정 연결 (F-AUTH-003)의 계산. 화면은 InvitePage.
 * 메일의 링크: /invite#invitationToken=<초대 토큰>. 토큰은 # 뒤라 서버 기록이나 다른 사이트에 넘어가지 않는다.
 */

/** 주소의 # 뒤에서 초대 토큰을 읽는다. 없으면 null */
export function inviteTokenOf(hash: string): string | null {
  const raw = hash.replace(/^#/, '')
  if (!raw) return null
  return new URLSearchParams(raw).get('invitationToken')?.trim() || null
}

/** 다른 브라우저에서 열 주소 (앱 안 브라우저 안내). 토큰까지 그대로 들어 있어야 연결할 수 있다 */
export const inviteUrl = (origin: string, token: string): string => `${origin}/invite#${new URLSearchParams({ invitationToken: token }).toString()}`

/** 초대 화면의 상황 (제목과 안내가 바뀐다: content/invite.ts) */
export type InviteView = 'missing' | 'inApp' | 'checking' | 'ready' | 'done' | 'unavailable' | 'inactive' | 'failed'

/**
 * 지금 상황 하나.
 * - checkCode: 초대 링크 확인(API-AUTH-004)이 실패한 서버 오류 코드
 * - linkCode: 방금 실패한 계정 연결(API-AUTH-005)의 코드. 링크나 회원의 문제면 화면이 바뀌고, 그 밖에는 ready 에서 한 줄로 알린다
 */
export function inviteView({ token, inApp, checked, checkCode, linkCode, done }: { token: string | null; inApp: boolean; checked: boolean; checkCode: string | null; linkCode: string | null; done: boolean }): InviteView {
  if (done) return 'done'
  if (!token) return 'missing'
  if (inApp) return 'inApp'
  const code = checkCode ?? linkCode
  // VALIDATION_FAILED: 메일에서 잘려 복사된 링크처럼 토큰 모양이 틀린 것
  if (code === 'INVITATION_UNAVAILABLE' || checkCode === 'VALIDATION_FAILED') return 'unavailable'
  if (code === 'USER_INACTIVE') return 'inactive'
  if (checkCode) return 'failed'
  return checked ? 'ready' : 'checking'
}

/** 개발 화면의 '개발' 상자에서 바꿔 볼 수 있는 상황. used 는 ready 에서 '이미 연결된 계정' 안내가 뜬 것 */
export type InvitePreview = InviteView | 'used'
export const INVITE_PREVIEWS: readonly { id: InvitePreview; label: string }[] = [
  { id: 'ready', label: '계정 연결' },
  { id: 'used', label: '이미 연결된 Google 계정' },
  { id: 'done', label: '연결 완료' },
  { id: 'unavailable', label: '만료된 링크' },
  { id: 'inactive', label: '비활성화된 계정' },
  { id: 'inApp', label: '앱 안 브라우저' },
  { id: 'checking', label: '확인하는 중' },
  { id: 'failed', label: '확인 실패' },
  { id: 'missing', label: '링크 없이 들어옴' },
]
export const readInvitePreview = (v: string | null, allowed: boolean): InvitePreview | null => (allowed ? (INVITE_PREVIEWS.find((x) => x.id === v)?.id ?? null) : null)

/** Google ID 토큰에 적힌 이메일 (연결한 계정을 화면에 보여 줄 때만). 확인은 서버가 하고, 못 읽으면 null */
export function emailOfIdToken(idToken: string): string | null {
  try {
    const part = idToken.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
    const bytes = Uint8Array.from(atob(part), (c) => c.charCodeAt(0))
    const { email } = JSON.parse(new TextDecoder().decode(bytes)) as { email?: unknown }
    return typeof email === 'string' && email ? email : null
  } catch {
    return null
  }
}
