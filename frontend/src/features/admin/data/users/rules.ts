import { isEmail, isStudentId } from '../common/mask'
import type { Role } from '../common/types'
import type { UserCreateInput } from './types'

/**
 * 사용자 관리 규칙 (순수 함수). 화면(미리 막기 · 칸 검사)과 예시 저장소(서버처럼 다시 확인)가 같이 쓴다.
 * 권한 · 상태 규칙(자기 자신 · 마지막 운영진)은 data/permissions.ts.
 */

/** 초대 링크 유효 시간 (F-AUTH-003 1) */
export const INVITATION_HOURS = 72
/** 초대 메일 재발송 간격 (F-AUTH-003 5) */
export const RESEND_GAP_MS = 60_000
/** 비활성화 뒤 개인정보 삭제까지 (F-AUTH-008 4) */
export const PURGE_AFTER_DAYS = 365
/** 기수 고르기 (최근 기수부터) */
export const COHORTS = [5, 4, 3, 2, 1] as const
export const CURRENT_COHORT = 4
export const USERS_PAGE_SIZE = 20
/** 한 번에 받을 수 있는 최대 인원 (API-AUTH-008 pageSize 최대) */
export const USERS_PAGE_MAX = 100
/** 변경 이력: 페이지당 20건 고정, 기본 최근 30일 (F-AUTH-009 3) */
export const HISTORY_PAGE_SIZE = 20
export const HISTORY_DEFAULT_DAYS = 30

export const ROLES: readonly Role[] = ['ADMIN', 'GENERAL']

/** 학번 중복 안내 (F-AUTH-008 예외 1) */
export const DUPLICATE_STUDENT_ID = '이미 등록된 학번입니다.'
/** 등록 이메일 중복 안내 (API-AUTH-010 · 011 409) */
export const DUPLICATE_EMAIL = '이미 등록된 이메일입니다.'
/** 재발송 간격 안내 (F-AUTH-003 5). 남은 초를 알면 뒤에 덧붙인다 */
export const RESEND_TOO_SOON = '초대 메일은 1분에 한 번만 보낼 수 있습니다.'
export const MAIL_NOT_SENT = '초대 메일을 보내지 못했습니다. 이메일 주소를 확인해 주세요.'
export const SELF_DEACTIVATION = '내 계정은 비활성화할 수 없습니다.'
export const USER_NOT_FOUND = '사용자를 찾을 수 없습니다.'
export const ADMIN_ONLY = '운영진만 사용할 수 있습니다.'
export const CHECK_INPUT = '입력한 내용을 확인해 주세요.'

/** 'YYYY-MM-DD' 한국 날짜 (daysAgo 만큼 전) */
export function kstYmd(now: number, daysAgo = 0): string {
  return new Date(now + 9 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10)
}

/** 변경 이력 기본 기간: 오늘을 포함한 최근 30일 */
export function recentRange(now: number, days: number = HISTORY_DEFAULT_DAYS): { startDate: string; endDate: string } {
  return { startDate: kstYmd(now, days - 1), endDate: kstYmd(now) }
}

/** 재발송까지 남은 시간 (밀리초). 지금 보낼 수 있으면 0 */
export function resendWaitMs(lastSentAt: string | null | undefined, now: number): number {
  if (!lastSentAt) return 0
  return Math.max(0, Date.parse(lastSentAt) + RESEND_GAP_MS - now)
}

/** 개인정보 삭제 예정 시각 (비활성화 + 1년) */
export function purgeAtOf(deactivatedAt: string | null): string | null {
  return deactivatedAt ? new Date(Date.parse(deactivatedAt) + PURGE_AFTER_DAYS * 86_400_000).toISOString() : null
}

export type UserFormErrors = Partial<Record<'name' | 'studentId' | 'email' | 'role' | 'cohort', string>>

/**
 * 추가 · 수정 칸 검사 (API-AUTH-010 상세 규칙: 모두 필수, 학번 숫자 10자리, 관리 유형 ADMIN · GENERAL).
 * 수정(partial)이면 보낸 칸만 본다. 학번은 수정에서 바꿀 수 없어 보지 않는다.
 */
export function validateUserInput(input: Partial<UserCreateInput>, mode: 'create' | 'update'): UserFormErrors {
  const e: UserFormErrors = {}
  const has = (k: keyof UserCreateInput) => mode === 'create' || input[k] !== undefined
  if (has('name') && !input.name?.trim()) e.name = '이름을 입력해 주세요.'
  if (mode === 'create' && !isStudentId(input.studentId ?? '')) e.studentId = '학번 숫자 10자리를 모두 입력해 주세요.'
  if (has('email') && !isEmail(input.email ?? '')) e.email = '이메일 형식을 확인해 주세요. 예: name@example.com'
  if (has('role') && !ROLES.includes(input.role as Role)) e.role = '유형을 선택해 주세요.'
  if (has('cohort') && !(Number.isInteger(input.cohort) && (input.cohort as number) >= 1)) e.cohort = '기수를 선택해 주세요.'
  return e
}
