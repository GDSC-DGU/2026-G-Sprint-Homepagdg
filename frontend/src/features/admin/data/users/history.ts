import { newId } from '../common/list'
import type { ActorRef, IsoTime, Role } from '../common/types'
import { ROLE_LABEL } from '../common/types'
import type { AdminStore } from '../store'
import type { UserHistoryEntry, UserLogType, UsersState } from './types'

/**
 * 사용자 변경 이력 (F-AUTH-009, API-AUTH-013). 이력은 덧붙이기만 한다 (수정 · 삭제 불가).
 * 예외는 개인정보 삭제: 그 회원의 식별 정보(userId · name)만 null 로 지우고 종류 · 시각은 남긴다.
 *
 * 다른 구역에서 사용자 이력을 남길 때 (예: 모집의 최종 합격자 일괄 등록):
 *   recordUserHistory(ctx.store, { actor, target: user, type: 'USERS_BULK_REGISTERED', content: '최종 합격자 일괄 등록 (5기)' }, isoNow(ctx))
 * 사용자 계정까지 만들 때는 registration.ts 의 bulkRegisterUsers 가 이력도 같이 남긴다.
 */

/** 종류 고르기 (API-AUTH-013 type 값 순서) */
export const LOG_TYPES: readonly UserLogType[] = [
  'USER_CREATED',
  'USERS_BULK_REGISTERED',
  'ROLE_CHANGED',
  'INVITATION_SENT',
  'INVITATION_RESENT',
  'GOOGLE_ACCOUNT_LINKED',
  'GOOGLE_ACCOUNT_UNLINKED',
  'USER_DEACTIVATED',
  'USER_REACTIVATED',
  'PERSONAL_DATA_DELETED',
]

export const LOG_TYPE_LABEL: Record<UserLogType, string> = {
  USER_CREATED: '사용자 추가',
  USERS_BULK_REGISTERED: '일괄 등록',
  ROLE_CHANGED: '유형 변경',
  INVITATION_SENT: '초대 메일 발송',
  INVITATION_RESENT: '초대 메일 재발송',
  GOOGLE_ACCOUNT_LINKED: 'Google 연결',
  GOOGLE_ACCOUNT_UNLINKED: 'Google 연결 해제',
  USER_DEACTIVATED: '비활성화',
  USER_REACTIVATED: '다시 활성화',
  PERSONAL_DATA_DELETED: '개인정보 삭제',
}

/** 처리자 → API 모양. 시스템은 userId 가 null (API-AUTH-013 200) */
export function logActor(a: ActorRef, selfId?: string): UserHistoryEntry['actor'] {
  if (a.kind === 'admin') return { type: 'ADMIN', userId: a.id, name: a.name }
  if (a.kind === 'self') return { type: 'SELF', userId: selfId ?? null, name: a.name }
  return { type: 'SYSTEM', userId: null, name: a.name }
}

/** '운영진A' · '본인' · '시스템' · 삭제된 회원은 '삭제된 회원' */
export const logActorLabel = (a: UserHistoryEntry['actor']) => a.name ?? '삭제된 회원'
export const logTargetLabel = (t: UserHistoryEntry['target']) => t.name ?? '삭제된 회원'

/** 메일을 보내지 못한 이력인지. API 에 결과 칸이 없어 내용 문장으로 본다 */
export const isMailFailure = (h: Pick<UserHistoryEntry, 'type' | 'content'>) => (h.type === 'INVITATION_SENT' || h.type === 'INVITATION_RESENT') && /못했|실패/.test(h.content)

// ── 내용 문장 (작업 내용만, 개인정보 값은 넣지 않는다. ROLE_LABEL 이 모두 받침으로 끝나 '으로'를 붙인다) ──

export const contentOf = {
  created: (role: Role, cohort: number) => `${cohort}기 ${ROLE_LABEL[role]}으로 추가했습니다.`,
  bulkRegistered: (cohort: number) => `최종 합격자를 ${cohort}기 일반 회원으로 일괄 등록했습니다.`,
  roleChanged: (from: Role, to: Role) => `${ROLE_LABEL[from]}에서 ${ROLE_LABEL[to]}으로 변경하고 로그아웃했습니다.`,
  invitation: (sent: boolean) => (sent ? '초대 링크를 보냈습니다. 72시간 동안 사용할 수 있습니다.' : '메일을 보내지 못했습니다.'),
  linked: () => 'Google 계정을 연결했습니다.',
  unlinked: () => 'Google 계정 연결을 해제하고 로그아웃했습니다.',
  deactivated: () => '계정을 비활성화하고 로그아웃했습니다.',
  reactivated: () => '계정을 다시 활성화했습니다.',
  purged: () => '비활성화 후 1년이 지나 개인정보를 삭제했습니다.',
}

export interface UserHistoryInput {
  actor: ActorRef
  target: { id: string; name: string }
  type: UserLogType
  content: string
}

function toEntry(input: UserHistoryInput, at: IsoTime): UserHistoryEntry {
  return {
    logId: newId('uh'),
    createdAt: at,
    actor: logActor(input.actor, input.target.id),
    target: { userId: input.target.id, name: input.target.name },
    type: input.type,
    content: input.content,
  }
}

/** state 에 이력 덧붙이기 (예시 저장소 안에서 store.set 과 함께) */
export function appendUserHistory(state: UsersState, inputs: readonly UserHistoryInput[], at: IsoTime): UsersState {
  return { ...state, history: [...state.history, ...inputs.map((i) => toEntry(i, at))] }
}

/** 다른 구역에서 이력 한 줄 남기기 */
export function recordUserHistory(store: AdminStore, input: UserHistoryInput, at: IsoTime): void {
  store.set('users', (s) => appendUserHistory(s, [input], at))
}
