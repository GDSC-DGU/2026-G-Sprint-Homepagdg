import { newId } from '../common/list'
import { isEmail, isStudentId } from '../common/mask'
import type { ActorRef } from '../common/types'
import type { AdminStore } from '../store'
import { appendUserHistory, contentOf, type UserHistoryInput } from './history'
import { newInvitation, simulateInvitationMail } from './mail'
import type { AdminUser } from './types'

/**
 * 최종 합격자 일괄 사용자 등록 (F-RCT-010, API-RCT-027 이 AUTH-010 회원 생성 · 초대를 다시 쓴다). 모집 담당이 예시 저장소에서 부른다:
 *   const r = bulkRegisterUsers(ctx.store, { people, cohort: 5, actor, now: ctx.now() })
 * - 지원서의 이름 · 학번 · 학과 · 이메일로 일반 회원(GENERAL)을 만들고 Google 연결 대기로 둔다
 * - 같은 학번 또는 이메일의 사용자가 있으면 제외 (skipped, 그 사용자 id 와 함께), 형식이 틀리면 실패 (failed), 나머지는 등록
 * - 초대 메일은 항상 보낸다 (흉내, 실패하면 사용자 관리에서 재발송)
 * - 사용자 변경 이력에 '일괄 등록' · '초대 링크 발송'으로 남긴다 (지원자별 처리 이력은 모집 담당이)
 */
export interface BulkRegisterPerson {
  /** 지원서 id 등 부르는 쪽의 열쇠 (결과에 그대로 돌려준다) */
  key: string
  name: string
  studentId: string
  email: string
  department?: string | null
}

export interface BulkRegisterResult {
  registered: { key: string; userId: string; mail: 'sent' | 'failed' }[]
  skipped: { key: string; reason: string; userId: string }[]
  failed: { key: string; reason: string }[]
}

export function bulkRegisterUsers(
  store: AdminStore,
  { people, cohort, actor, now }: { people: readonly BulkRegisterPerson[]; cohort: number; actor: ActorRef; now: number },
): BulkRegisterResult {
  const result: BulkRegisterResult = { registered: [], skipped: [], failed: [] }
  // 같은 학번 또는 이메일 (AUTH-010 중복 기준)
  const byStudentId = new Map(store.get('users').users.map((u) => [u.studentId, u.id]))
  const byEmail = new Map(store.get('users').users.map((u) => [u.email.trim().toLowerCase(), u.id]))
  const at = new Date(now).toISOString()
  const created: AdminUser[] = []
  const logs: UserHistoryInput[] = []

  for (const p of people) {
    const existing = byStudentId.get(p.studentId) ?? byEmail.get(p.email.trim().toLowerCase())
    if (existing) {
      result.skipped.push({ key: p.key, reason: '이미 등록됨 · 제외', userId: existing })
      continue
    }
    if (!p.name.trim() || !isStudentId(p.studentId) || !isEmail(p.email)) {
      result.failed.push({ key: p.key, reason: !isStudentId(p.studentId) ? '학번 형식이 올바르지 않습니다.' : !isEmail(p.email) ? '이메일 형식이 올바르지 않습니다.' : '이름이 비어 있습니다.' })
      continue
    }
    const id = newId('user')
    byStudentId.set(p.studentId, id)
    byEmail.set(p.email.trim().toLowerCase(), id)
    const sent = simulateInvitationMail(p.email)
    const user: AdminUser = {
      id,
      name: p.name.trim(),
      studentId: p.studentId,
      email: p.email.trim(),
      role: 'GENERAL',
      cohort,
      isActive: true,
      googleEmail: null,
      invitation: newInvitation(now, sent),
      deactivatedAt: null,
      department: p.department?.trim() || null,
      created: { by: actor, at },
    }
    created.push(user)
    logs.push({ actor, target: user, type: 'USERS_BULK_REGISTERED', content: contentOf.bulkRegistered(cohort) })
    logs.push({ actor, target: user, type: 'INVITATION_SENT', content: contentOf.invitation(sent) })
    result.registered.push({ key: p.key, userId: user.id, mail: sent ? 'sent' : 'failed' })
  }

  if (created.length) store.set('users', (s) => appendUserHistory({ ...s, users: [...s.users, ...created] }, logs, at))
  return result
}
