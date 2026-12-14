import type { UserCore } from '../common/accounts'
import type { AuditStamp, IsoTime, Page, PageQuery, Role } from '../common/types'

/**
 * 사용자 관리 (F-AUTH-003 · 007 · 008 · 009, API-AUTH-006~013).
 * 응답 · 요청 모양은 docs/api/openapi.yaml 과 같은 이름을 쓴다 (나중에 http 구현이 그대로 넘길 수 있게).
 * UserCore 필드(common/accounts.ts)는 인증 · 권한이 읽으므로 이름 · 뜻을 유지한다.
 */

/** 초대 링크 (F-AUTH-003): 72시간 · 1회용. 다시 보내면 이전 링크는 무효 */
export interface InvitationState {
  /** 마지막으로 보낸(보내려 한) 시각. 재발송은 1분 간격 (F-AUTH-003 5) */
  sentAt: IsoTime
  /** 유효 기간 끝 (보낸 시각 + 72시간) */
  expiresAt: IsoTime
  /** 마지막 발송이 실패함. 사용자 등록은 그대로이고 재발송으로 다시 보낸다 (API-AUTH-010 201) */
  mailFailed: boolean
}

/** 예시 저장소에 두는 사용자 한 명 */
export interface AdminUser extends UserCore {
  /** Google 연결 대기 중이면 지금 초대 링크. 연결되면 null */
  invitation: InvitationState | null
  /** 비활성화된 시각 (1년 뒤 개인정보 삭제, F-AUTH-008 4) */
  deactivatedAt: IsoTime | null
  /** 최종 합격자 일괄 등록(API-RCT-027)으로 들어온 사용자의 학과. 직접 추가하면 null */
  department: string | null
  created: AuditStamp
}

/** API-AUTH-008 목록 한 줄: 학번은 가려서 */
export interface UserRow {
  userId: string
  name: string
  maskedStudentId: string
  email: string
  /** 연결 대기면 null */
  googleEmail: string | null
  role: Role
  cohort: number
  isActive: boolean
  googleConnected: boolean
}

/** API-AUTH-009 수정 팝업용 한 명: 학번 전체 */
export interface UserDetail extends Omit<UserRow, 'maskedStudentId'> {
  studentId: string
}

/** API-AUTH-008 쿼리 */
export interface UserListQuery extends PageQuery {
  role?: Role
  /** 이름 · 학번 · 이메일 · Google 계정 이메일 */
  keyword?: string
}

/**
 * API-AUTH-008 응답 + 화면이 쓰는 값 (명세 API 에는 없음. 서버에 붙일 때는 role 별 totalCount 로 대신하거나 더해 달라고 한다).
 */
export interface UserListResult extends Page<UserRow> {
  /** 탭마다 인원 수 (검색어 반영) */
  counts: Record<'all' | Role, number>
  /** 활성 운영진 수: '활성 운영진 최소 1명' 규칙을 화면에서 미리 막으려고 */
  activeAdmins: number
  /** Google 연결 대기 중인 활성 사용자 수 (목록 위 안내) */
  pendingLinks: number
}

/** API-AUTH-010 요청 (모두 필수) */
export interface UserCreateInput {
  name: string
  studentId: string
  email: string
  role: Role
  cohort: number
}

/** API-AUTH-011 요청: 바꿀 칸만 (학번 · 활성 상태는 여기서 바꾸지 않음) */
export type UserUpdateInput = Partial<Pick<UserCreateInput, 'name' | 'email' | 'role' | 'cohort'>>

/** API-AUTH-006 · 007 · 010: 초대 메일을 보낸 결과 */
export interface InvitationResult {
  invitationEmailSent: boolean
}

// ── 변경 이력 (F-AUTH-009, API-AUTH-013) ──

/** 이력 종류 (API-AUTH-013 type 값) */
export type UserLogType =
  | 'USER_CREATED'
  | 'USERS_BULK_REGISTERED'
  | 'ROLE_CHANGED'
  | 'INVITATION_SENT'
  | 'INVITATION_RESENT'
  | 'GOOGLE_ACCOUNT_LINKED'
  | 'GOOGLE_ACCOUNT_UNLINKED'
  | 'USER_DEACTIVATED'
  | 'USER_REACTIVATED'
  | 'PERSONAL_DATA_DELETED'

/** API-AUTH-013 한 줄. 개인정보가 삭제된 회원은 userId · name 이 null */
export interface UserHistoryEntry {
  logId: string
  createdAt: IsoTime
  actor: { type: 'ADMIN' | 'SELF' | 'SYSTEM'; userId: string | null; name: string | null }
  target: { userId: string | null; name: string | null }
  type: UserLogType
  /** 작업 내용만 ('회원 계정을 비활성화함'). 이름 · 이메일 같은 개인정보 값은 넣지 않는다 */
  content: string
}

export interface UsersState {
  users: AdminUser[]
  /** 최신이 뒤 (수정 · 삭제 불가: 덧붙이기만 한다, F-AUTH-009 3) */
  history: UserHistoryEntry[]
}

/** API-AUTH-013 쿼리. 날짜는 'YYYY-MM-DD' 한국 날짜, 둘 다 비우면 최근 30일 */
export interface UserHistoryQuery {
  type?: UserLogType
  startDate?: string
  endDate?: string
  /** 처리자 이름 · 대상 이름 · 내용 */
  keyword?: string
  page?: number
}
