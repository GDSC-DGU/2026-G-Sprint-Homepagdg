import { beforeAll, describe, expect, it } from 'vitest'
import { setMockOptions } from '../common/mockContext'
import { createMockAdminRepositories } from '../repositories'
import { createAdminStore, memoryStorage } from '../store'
import { createSessionStore } from './session'

const T0 = Date.parse('2026-11-01T03:00:00Z')

beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))

function setup() {
  const storage = memoryStorage()
  const store = createAdminStore({ storage, now: () => T0 })
  const session = createSessionStore(storage)
  const repos = createMockAdminRepositories({ store, session, now: () => T0 })
  return { store, session, repos }
}

describe('관리자 화면의 나 (예시 저장소)', () => {
  it('운영진 계정으로 들어가기 → me → 나가기. 세션에는 사용자 id 만 남는다', async () => {
    const { repos, session } = setup()
    expect(await repos.auth.me()).toBeNull()
    expect(await repos.auth.enter('user-admin-a')).toEqual({ id: 'user-admin-a', name: '운영진A', role: 'ADMIN' })
    expect(session.read()).toEqual({ userId: 'user-admin-a', since: T0 })
    expect(await repos.auth.me()).toMatchObject({ id: 'user-admin-a' })
    await repos.auth.logout()
    expect(await repos.auth.me()).toBeNull()
  })

  it('일반 회원 · 비활성 운영진 · 없는 사용자는 들어갈 수 없다', async () => {
    const { repos, store } = setup()
    const general = store.get('users').users.find((u) => u.role === 'GENERAL')!
    expect(await repos.auth.enter(general.id)).toBeNull()
    expect(await repos.auth.enter('user-admin-d')).toBeNull()
    expect(await repos.auth.enter('nope')).toBeNull()
  })

  it('들어온 뒤 비활성화되거나 일반 회원이 되면 다음 확인 때 나간다 (로그인 무효화 흉내)', async () => {
    const { repos, store } = setup()
    await repos.auth.enter('user-admin-b')
    store.set('users', (s) => ({ ...s, users: s.users.map((u) => (u.id === 'user-admin-b' ? { ...u, role: 'GENERAL' as const } : u)) }))
    expect(await repos.auth.me()).toBeNull()
  })
})
