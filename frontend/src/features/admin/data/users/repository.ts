import type { Page } from '../common/types'
import type { InvitationResult, UserCounts, UserCreateInput, UserDetail, UserHistoryEntry, UserHistoryQuery, UserListQuery, UserRow, UserUpdateInput } from './types'

/**
 * 사용자 관리 저장소 (메서드 하나 = 명세서 API 하나, docs/api/openapi.yaml AUTH 묶음).
 * 상태 규칙(자기 자신 · 마지막 운영진 · 재발송 1분)은 data/permissions.ts + data/users/rules.ts 를 서버처럼 한 번 더 확인한다.
 * 예시 구현은 mockRepository.ts, 실제 서버 구현은 httpRepository.ts (VITE_ADMIN_USERS=live).
 * 실패 code: 학번 · 이메일 중복 CONFLICT(칸별 fields) · 마지막 운영진 CONFLICT · 자기 자신 FORBIDDEN · 1분 안 재발송 RATE_LIMITED · 메일 실패 MAIL_FAILED.
 */
export interface UsersRepository {
  /** API-AUTH-008 GET /api/v1/admin/users?role&keyword&page&pageSize (학번 가림) */
  list(query: UserListQuery): Promise<Page<UserRow>>
  /** 유형 탭마다 인원 수. 따로 있는 API 가 아니라 AUTH-008 의 전체 개수로 센다 */
  counts(keyword?: string): Promise<UserCounts>
  /** API-AUTH-009 GET /api/v1/admin/users/{userId} (수정 팝업용, 학번 전체) */
  get(userId: string): Promise<UserDetail>
  /** API-AUTH-010 POST /api/v1/admin/users — 활성 · 연결 대기로 추가하고 초대 메일 발송. 메일이 실패해도 등록은 유지 */
  create(input: UserCreateInput): Promise<{ userId: string } & InvitationResult>
  /** API-AUTH-011 PATCH /api/v1/admin/users/{userId} — 바꿀 칸만. 관리 유형을 바꾸면 그 사람의 로그인을 해제 */
  update(userId: string, input: UserUpdateInput): Promise<void>
  /** API-AUTH-012 PATCH /api/v1/admin/users/status { userIds, isActive } — 하나라도 조건에 안 맞으면 전체를 처리하지 않음 */
  setActive(userIds: string[], isActive: boolean): Promise<void>
  /** API-AUTH-006 POST /api/v1/admin/users/{userId}/invitations — 새 링크(이전 링크 무효), 1분 간격 */
  resendInvitation(userId: string): Promise<void>
  /** API-AUTH-007 DELETE /api/v1/admin/users/{userId}/google-account — 연결 · 로그인 해제, 연결 대기로 돌리고 새 초대 메일 */
  unlinkGoogle(userId: string): Promise<InvitationResult>
  /** API-AUTH-013 GET /api/v1/admin/user-change-logs?type&startDate&endDate&keyword&page (20건, 최신순) */
  history(query: UserHistoryQuery): Promise<Page<UserHistoryEntry>>
}
