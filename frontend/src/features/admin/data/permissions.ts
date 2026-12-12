import type { UserCore } from './common/accounts'
import type { AdminRole, Role } from './common/types'

/**
 * 권한 규칙 (명세서 세부 정책을 한곳에). 화면은 이 함수로 메뉴 · 버튼을 숨기거나 막고,
 * 예시 저장소(mock)는 같은 함수로 한 번 더 막는다 (서버가 다시 확인하는 것처럼).
 *
 * 결과는 { allowed, reason }: 막을 때는 이유 문장(~습니다체)을 같이 준다.
 *   const d = canDeactivateUser(me, user, activeAdmins)
 *   <Button disabledReason={d.allowed ? undefined : d.reason}>비활성화</Button>
 *
 * 관리 유형 (F-AUTH-007): 운영진(ADMIN) · 일반 회원(GENERAL). 일반 회원은 관리자 화면에 들어오지 못한다.
 * 운영진끼리는 권한 차이가 없다. 운영진을 막는 것은 상태 규칙뿐이다:
 * 자기 자신 비활성화 금지, 활성 운영진 0명 금지 (F-AUTH-007 4 · 5).
 */
export type Decision = { allowed: true; reason?: undefined } | { allowed: false; reason: string }

const ok: Decision = { allowed: true }
const no = (reason: string): Decision => ({ allowed: false, reason })

/** 권한을 따질 때의 '나' (로그인한 운영진) */
export interface PermissionActor {
  id: string
  role: AdminRole
}
/** 권한을 따질 때의 대상 사용자 */
export type PermissionTarget = Pick<UserCore, 'id' | 'role' | 'isActive' | 'googleEmail'>

/** 명세 안내 문구 (F-AUTH-007 예외 4, API-AUTH-011 · 012 의 409 LAST_ACTIVE_ADMIN) */
export const LAST_ACTIVE_ADMIN = '활성 운영진이 최소 1명 있어야 해요.'

// ── 관리자 화면 · 메뉴 ──

/** F-AUTH-007 2 · 3: 운영진(ADMIN)이고 활성인 계정만 */
export function canUseAdmin(u: Pick<UserCore, 'role' | 'isActive'>): Decision {
  if (u.role !== 'ADMIN') return no('운영진만 쓸 수 있는 페이지입니다.')
  if (!u.isActive) return no('비활성화된 사용자입니다. 운영진에게 문의해 주세요.')
  return ok
}

export const isAdminRole = (r: Role): r is AdminRole => r === 'ADMIN'

/** 관리 구역 = 사이드바 메뉴 묶음 */
export type AdminArea = 'dashboard' | 'boards' | 'projects' | 'contents' | 'users' | 'recruit'

/**
 * 구역별로 들어갈 수 있는 관리 유형. 지금은 모든 구역이 운영진.
 * 나중에 구역별로 나누게 되면 여기만 바꾸면 사이드바에서 사라지고, 주소로 직접 들어오면 대시보드로 돌아간다.
 */
export const AREA_ACCESS: Record<AdminArea, readonly AdminRole[]> = {
  dashboard: ['ADMIN'],
  boards: ['ADMIN'],
  projects: ['ADMIN'],
  contents: ['ADMIN'],
  users: ['ADMIN'],
  recruit: ['ADMIN'],
}

/** '/admin/users/history' → 'users'. 관리자 주소가 아니면 null */
export function areaOfPath(pathname: string): AdminArea | null {
  const m = /^\/admin(?:\/([^/?#]+))?/.exec(pathname.replace(/\/+$/, ''))
  if (!m) return null
  const seg = m[1]
  if (!seg) return 'dashboard'
  return (['boards', 'projects', 'contents', 'users', 'recruit'] as const).find((a) => a === seg) ?? null
}

export const canAccessArea = (role: AdminRole, area: AdminArea) => AREA_ACCESS[area].includes(role)

/** 권한 없는 주소에 직접 들어오면 대시보드로. 모르는 주소(404)는 막지 않는다 */
export function canAccessPath(role: AdminRole, pathname: string): boolean {
  const area = areaOfPath(pathname)
  return area === null || canAccessArea(role, area)
}

// ── 사용자 관리 (F-AUTH-003 · 007 · 008) ──

/**
 * 비활성화 (API-AUTH-012). 자기 자신은 안 되고, 활성 운영진이 0명이 되면 안 된다.
 * activeAdminCount: 지금 활성 상태인 운영진 수 (대상을 포함한 수)
 */
export function canDeactivateUser(actor: PermissionActor, target: PermissionTarget, activeAdminCount: number): Decision {
  if (!target.isActive) return no('이미 비활성 상태입니다.')
  if (target.id === actor.id) return no('자기 자신은 비활성화할 수 없습니다.')
  if (target.role === 'ADMIN' && activeAdminCount <= 1) return no(LAST_ACTIVE_ADMIN)
  return ok
}

/** 재활성화 (API-AUTH-012) */
export function canReactivateUser(target: PermissionTarget): Decision {
  return target.isActive ? no('이미 활성 상태입니다.') : ok
}

/**
 * 관리 유형 변경 (API-AUTH-011). 운영진 → 일반 회원으로 바꿔 활성 운영진이 0명이 되면 안 된다.
 * activeAdminCount: 지금 활성 상태인 운영진 수 (대상을 포함한 수)
 */
export function canChangeRole(target: PermissionTarget, next: Role, activeAdminCount: number): Decision {
  if (target.role === next) return ok
  if (target.role === 'ADMIN' && target.isActive && activeAdminCount <= 1) return no(LAST_ACTIVE_ADMIN)
  return ok
}

/** 초대 메일 재발송 (API-AUTH-006): 활성이고 Google 계정이 아직 연결되지 않은 사용자만 */
export function canResendInvitation(target: PermissionTarget): Decision {
  if (!target.isActive) return no('비활성 사용자에게는 초대 메일을 보낼 수 없습니다.')
  if (target.googleEmail) return no('이미 Google 계정이 연결된 사용자입니다. 계정을 바꾸려면 먼저 연결을 해제해 주세요.')
  return ok
}

/** Google 계정 연결 해제 (API-AUTH-007): 연결된 사용자만 */
export function canUnlinkGoogle(target: PermissionTarget): Decision {
  return target.googleEmail ? ok : no('연결된 Google 계정이 없습니다.')
}

// ── 모집 관리 (P-ARC) ──

/**
 * 결과 잠금 해제 (F-ARC-017). 예전 명세는 'Lead 만'이었지만 운영진이 하나로 합쳐져 운영진 모두 할 수 있다
 * (F-AUTH-007 2: 전형 결과 잠금 해제는 전형 결과 처리 규칙에 따름). 규칙이 다시 생기면 여기만 바꾼다.
 */
export function canUnlockApplicantResult(_actor: PermissionActor): Decision {
  return ok
}

/**
 * 권한 표 (docs/ADMIN.md 와 같은 내용, 테스트가 함수와 맞는지 확인한다).
 * 여기 없는 행동(게시글 · 댓글 삭제, 관리자 글쓰기, 프로젝트 · 콘텐츠 전부, 지원폼 · 평가 기준 · 결과 처리 · 메일 발송 · 면접 일정 …)은 운영진 모두 가능.
 */
export const PERMISSION_TABLE = [
  { action: '관리자 화면 쓰기', spec: 'F-AUTH-007', admin: '가능', general: '불가 (홈으로)' },
  { action: '사용자 추가 · 수정 · 관리 유형 변경', spec: 'F-AUTH-008', admin: '가능 (활성 운영진 0명이 되는 변경 제외)', general: '불가' },
  { action: '사용자 비활성화', spec: 'F-AUTH-007', admin: '자기 자신 · 마지막 활성 운영진 제외', general: '불가' },
  { action: '초대 메일 재발송 · Google 연결 해제', spec: 'F-AUTH-003', admin: '가능', general: '불가' },
  { action: '지원자 결과 잠금 해제', spec: 'F-ARC-017', admin: '가능', general: '불가' },
] as const
