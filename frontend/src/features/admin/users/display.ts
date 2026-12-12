import type { Role } from '../data/common/types'
import type { PermissionTarget } from '../data/permissions'
import type { UserDetail, UserRow } from '../data/users/types'

/** 화면 글자 모음 (사용자 관리). 부품이 아닌 것만: 부품 파일은 부품만 내보낸다 (oxlint only-export-components) */

/** 추가 팝업의 관리 유형 고르기 순서 (기본 일반 회원) */
export const ROLE_OPTIONS: readonly Role[] = ['GENERAL', 'ADMIN']

/** 관리 유형 안내 (F-AUTH-007). 규칙은 data/permissions.ts */
export const ROLE_GUIDE: Record<Role, string> = {
  ADMIN: '관리자 화면 전체를 씁니다. 운영진끼리 권한 차이는 없습니다. 자기 자신은 비활성화할 수 없고, 활성 운영진은 최소 1명 있어야 합니다.',
  GENERAL: '관리자 화면에는 들어오지 못합니다. 연결한 Google 계정으로 로그인해 게시글 · 댓글을 씁니다.',
}

/** '예시 멤버 01 · 2026****01' (팝업 · 알림의 대상 표시) */
export const targetLabel = (u: Pick<UserRow, 'name' | 'maskedStudentId'>) => `${u.name} · ${u.maskedStudentId}`

/** 초대 메일이 실패했을 때 안내 */
export const mailFailedHint = '이메일 주소를 확인하고 목록의 [초대 메일 재발송]으로 다시 보내 주세요.'

/** 목록 한 줄 · 수정 팝업의 사용자 → 권한 함수의 대상 (API 모양은 userId) */
export const asTarget = (u: Pick<UserRow | UserDetail, 'userId' | 'role' | 'isActive' | 'googleEmail'>): PermissionTarget => ({ id: u.userId, role: u.role, isActive: u.isActive, googleEmail: u.googleEmail })
