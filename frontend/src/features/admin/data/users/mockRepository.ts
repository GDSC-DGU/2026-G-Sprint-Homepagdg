import { AdminRepoError } from '../common/errors'
import { byNewest, matchesQuery, newId, paginate } from '../common/list'
import { maskStudentId } from '../common/mask'
import { isoNow, requireActor, respond, type MockContext } from '../common/mockContext'
import { canChangeRole, canReactivateUser, canResendInvitation, canUnlinkGoogle, LAST_ACTIVE_ADMIN } from '../permissions'
import { appendUserHistory, contentOf, type UserHistoryInput } from './history'
import { newInvitation, simulateInvitationMail } from './mail'
import { ADMIN_ONLY, CHECK_INPUT, DUPLICATE_EMAIL, DUPLICATE_STUDENT_ID, HISTORY_PAGE_SIZE, kstYmd, MAIL_NOT_SENT, recentRange, RESEND_TOO_SOON, resendWaitMs, SELF_DEACTIVATION, USER_NOT_FOUND, USERS_PAGE_SIZE, validateUserInput } from './rules'
import type { UsersRepository } from './repository'
import type { AdminUser, UserDetail, UserRow, UsersState } from './types'

export const toRow = (u: AdminUser): UserRow => ({
  userId: u.id,
  name: u.name,
  maskedStudentId: maskStudentId(u.studentId),
  email: u.email,
  googleEmail: u.googleEmail,
  role: u.role,
  cohort: u.cohort,
  isActive: u.isActive,
  googleConnected: u.googleEmail !== null,
})

export const toDetail = (u: AdminUser): UserDetail => ({
  userId: u.id,
  name: u.name,
  studentId: u.studentId,
  email: u.email,
  googleEmail: u.googleEmail,
  role: u.role,
  cohort: u.cohort,
  isActive: u.isActive,
  googleConnected: u.googleEmail !== null,
})

const activeAdminsOf = (users: readonly AdminUser[]) => users.filter((u) => u.role === 'ADMIN' && u.isActive).length

/**
 * 사용자 관리 예시 저장소 (API-AUTH-006~013 흉내). 서버가 할 확인(칸 · 학번 중복 · 자기 자신 · 마지막 운영진 · 재발송 1분)을 같이 한다.
 * 메일은 보내지 않고 결과만 정한다 (mail.ts: bounce 로 시작하는 주소는 실패).
 * '로그인 해제'는 예시 저장소에 로그인이 없어 흉내만: 관리자 화면에 들어와 있던 사람이 비활성 · 일반 회원이 되면 auth.me() 가 null 이 된다.
 */
export function createMockUsersRepository(ctx: MockContext): UsersRepository {
  const state = () => ctx.store.get('users')
  const find = (userId: string): AdminUser => {
    const u = state().users.find((x) => x.id === userId)
    if (!u) throw new AdminRepoError('NOT_FOUND', USER_NOT_FOUND)
    return u
  }
  const matching = (keyword?: string) => state().users.filter((u) => matchesQuery(keyword, [u.name, u.studentId, u.email, u.googleEmail]))
  const save = (update: (s: UsersState) => UsersState, logs: UserHistoryInput[]) => ctx.store.set('users', (s) => appendUserHistory(update(s), logs, isoNow(ctx)))
  const patch = (userId: string, fields: Partial<AdminUser>) => (s: UsersState): UsersState => ({ ...s, users: s.users.map((u) => (u.id === userId ? { ...u, ...fields } : u)) })
  /** 등록 이메일은 대소문자 · 앞뒤 공백을 무시하고 겹치면 안 된다 (비활성 회원 포함, API-AUTH-010 · 011) */
  const emailTaken = (email: string, except?: string) => state().users.some((u) => u.id !== except && u.email.trim().toLowerCase() === email.trim().toLowerCase())
  const actorFor = () => {
    const actor = requireActor(ctx)
    if (actor.kind !== 'admin') throw new AdminRepoError('FORBIDDEN', ADMIN_ONLY)
    return actor
  }

  return {
    list: ({ role, keyword, page, pageSize = USERS_PAGE_SIZE }) => respond(() => paginate(matching(keyword).filter((u) => !role || u.role === role).map(toRow), { page, pageSize })),

    counts: (keyword) =>
      respond(() => {
        const found = matching(keyword)
        const admins = found.filter((u) => u.role === 'ADMIN').length
        return { all: found.length, ADMIN: admins, GENERAL: found.length - admins }
      }),

    get: (userId) => respond(() => toDetail(find(userId))),

    create: (input) =>
      respond(() => {
        const actor = actorFor()
        const fields = validateUserInput(input, 'create')
        if (Object.keys(fields).length) throw new AdminRepoError('VALIDATION', CHECK_INPUT, { fields })
        if (state().users.some((u) => u.studentId === input.studentId)) throw new AdminRepoError('CONFLICT', DUPLICATE_STUDENT_ID, { fields: { studentId: DUPLICATE_STUDENT_ID } })
        if (emailTaken(input.email)) throw new AdminRepoError('CONFLICT', DUPLICATE_EMAIL, { fields: { email: DUPLICATE_EMAIL } })
        const now = ctx.now()
        const sent = simulateInvitationMail(input.email)
        const user: AdminUser = {
          id: newId('user'),
          name: input.name.trim(),
          studentId: input.studentId,
          email: input.email.trim(),
          role: input.role,
          cohort: input.cohort,
          isActive: true,
          googleEmail: null,
          invitation: newInvitation(now, sent),
          deactivatedAt: null,
          department: null,
          created: { by: actor, at: isoNow(ctx) },
        }
        save((s) => ({ ...s, users: [...s.users, user] }), [
          { actor, target: user, type: 'USER_CREATED', content: contentOf.created(user.role, user.cohort) },
          { actor, target: user, type: 'INVITATION_SENT', content: contentOf.invitation(sent) },
        ])
        return { userId: user.id, invitationEmailSent: sent }
      }),

    update: (userId, input) =>
      respond(() => {
        const actor = actorFor()
        const u = find(userId)
        const fields = validateUserInput(input, 'update')
        if (Object.keys(fields).length) throw new AdminRepoError('VALIDATION', CHECK_INPUT, { fields })
        if (input.email !== undefined && emailTaken(input.email, userId)) throw new AdminRepoError('CONFLICT', DUPLICATE_EMAIL, { fields: { email: DUPLICATE_EMAIL } })
        const role = input.role ?? u.role
        const d = canChangeRole(u, role, activeAdminsOf(state().users))
        if (!d.allowed) throw new AdminRepoError('CONFLICT', d.reason)
        const next: Partial<AdminUser> = {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.email !== undefined ? { email: input.email.trim() } : {}),
          ...(input.cohort !== undefined ? { cohort: input.cohort } : {}),
          role,
        }
        // 정보 수정(이름 · 이메일 · 기수)은 이력 종류에 없다 (F-AUTH-009 1). 관리 유형 변경만 남긴다
        const logs: UserHistoryInput[] = role !== u.role ? [{ actor, target: { id: u.id, name: next.name ?? u.name }, type: 'ROLE_CHANGED', content: contentOf.roleChanged(u.role, role) }] : []
        save(patch(userId, next), logs)
      }),

    setActive: (userIds, isActive) =>
      respond(() => {
        const actor = actorFor()
        if (!userIds.length) throw new AdminRepoError('VALIDATION', '사용자를 한 명 이상 선택해 주세요.')
        const users = state().users
        const targets = userIds.map((id) => users.find((u) => u.id === id))
        if (targets.some((t) => !t)) throw new AdminRepoError('NOT_FOUND', '선택한 사용자 중 찾을 수 없는 사용자가 있습니다.')
        const list = targets as AdminUser[]
        // 하나라도 조건에 안 맞으면 전체를 처리하지 않는다 (API-AUTH-012)
        if (isActive) {
          const bad = list.find((t) => !canReactivateUser(t).allowed)
          if (bad) throw new AdminRepoError('CONFLICT', `${bad.name}: ${canReactivateUser(bad).reason}`)
        } else {
          if (list.some((t) => t.id === actor.id)) throw new AdminRepoError('FORBIDDEN', SELF_DEACTIVATION)
          const already = list.find((t) => !t.isActive)
          if (already) throw new AdminRepoError('CONFLICT', `${already.name}: 이미 비활성 상태입니다.`)
          // 여러 명을 한꺼번에 비활성화해도 활성 운영진이 0명이 되면 안 된다
          const leftAdmins = activeAdminsOf(users) - list.filter((t) => t.role === 'ADMIN').length
          if (list.some((t) => t.role === 'ADMIN') && leftAdmins < 1) throw new AdminRepoError('CONFLICT', LAST_ACTIVE_ADMIN)
        }
        const at = isoNow(ctx)
        const ids = new Set(userIds)
        save(
          (s) => ({ ...s, users: s.users.map((u) => (ids.has(u.id) ? { ...u, isActive, deactivatedAt: isActive ? null : at } : u)) }),
          list.map((t) => ({ actor, target: t, type: isActive ? ('USER_REACTIVATED' as const) : ('USER_DEACTIVATED' as const), content: isActive ? contentOf.reactivated() : contentOf.deactivated() })),
        )
      }),

    resendInvitation: (userId) =>
      respond(() => {
        const actor = actorFor()
        const u = find(userId)
        const d = canResendInvitation(u)
        if (!d.allowed) throw new AdminRepoError(u.isActive ? 'CONFLICT' : 'FORBIDDEN', d.reason)
        const now = ctx.now()
        const wait = resendWaitMs(u.invitation?.sentAt, now)
        if (wait > 0) throw new AdminRepoError('RATE_LIMITED', `${RESEND_TOO_SOON} ${Math.ceil(wait / 1000)}초 뒤에 다시 보내 주세요.`)
        if (!simulateInvitationMail(u.email)) {
          // 실패하면 아직 유효한 이전 링크는 그대로 쓸 수 있다 (F-AUTH-003 1). 다시 누르기까지의 1분은 센다
          ctx.store.set('users', patch(userId, { invitation: u.invitation ? { ...u.invitation, sentAt: new Date(now).toISOString(), mailFailed: true } : newInvitation(now, false) }))
          throw new AdminRepoError('MAIL_FAILED', MAIL_NOT_SENT)
        }
        save(patch(userId, { invitation: newInvitation(now, true) }), [{ actor, target: u, type: 'INVITATION_RESENT', content: contentOf.invitation(true) }])
      }),

    unlinkGoogle: (userId) =>
      respond(() => {
        const actor = actorFor()
        const u = find(userId)
        const d = canUnlinkGoogle(u)
        if (!d.allowed) throw new AdminRepoError('CONFLICT', d.reason)
        const sent = simulateInvitationMail(u.email)
        save(patch(userId, { googleEmail: null, invitation: newInvitation(ctx.now(), sent) }), [
          { actor, target: u, type: 'GOOGLE_ACCOUNT_UNLINKED', content: contentOf.unlinked() },
          { actor, target: u, type: 'INVITATION_SENT', content: contentOf.invitation(sent) },
        ])
        return { invitationEmailSent: sent }
      }),

    history: ({ type, startDate, endDate, keyword, page }) =>
      respond(() => {
        if (!!startDate !== !!endDate) throw new AdminRepoError('VALIDATION', '시작일과 종료일을 모두 선택해 주세요.')
        const range = startDate && endDate ? { startDate, endDate } : recentRange(ctx.now())
        if (range.startDate > range.endDate) throw new AdminRepoError('VALIDATION', '종료일은 시작일이나 그 뒤로 선택해 주세요.')
        const rows = state()
          .history.filter((h) => !type || h.type === type)
          .filter((h) => {
            const day = kstYmd(Date.parse(h.createdAt))
            return day >= range.startDate && day <= range.endDate
          })
          .filter((h) => matchesQuery(keyword, [h.actor.name, h.target.name, h.content]))
          .sort(byNewest((h) => h.createdAt))
        return paginate(rows, { page, pageSize: HISTORY_PAGE_SIZE })
      }),
  }
}
