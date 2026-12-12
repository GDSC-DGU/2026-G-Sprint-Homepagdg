import type { AdminMe, UserCore } from '../common/accounts'
import { respond, type MockContext } from '../common/mockContext'
import { canUseAdmin } from '../permissions'
import type { AuthRepository } from './repository'
import type { SessionStore } from './session'

export function toAdminMe(u: UserCore): AdminMe | null {
  if (u.role !== 'ADMIN' || !canUseAdmin(u).allowed) return null
  return { id: u.id, name: u.name, role: u.role }
}

/**
 * 인증 예시 저장소: sessionStorage 에 '누가 들어왔는지(사용자 id)'만 둔다.
 * 그 사람이 사용자 관리에서 비활성화되거나 일반 회원으로 바뀌면 다음 확인 때 나간다 (F-AUTH-007 6: 로그인 무효화 흉내).
 */
export function createMockAuthRepository(ctx: MockContext, session: SessionStore): AuthRepository {
  const users = () => ctx.store.get('users').users
  const current = () => {
    const s = session.read()
    return s ? users().find((u) => u.id === s.userId) : undefined
  }

  return {
    enter: (userId) =>
      respond(() => {
        const u = users().find((x) => x.id === userId)
        const me = u ? toAdminMe(u) : null
        if (me) session.write({ userId: me.id, since: ctx.now() })
        return me
      }),

    me: () =>
      respond(() => {
        const u = current()
        const me = u ? toAdminMe(u) : null
        // 계정이 비활성 · 일반 회원이 되었거나 '예시 데이터 처음으로'로 사라졌으면 나간다
        if (!me) session.clear()
        return me
      }),

    logout: () =>
      respond(() => {
        session.clear()
      }),
  }
}
