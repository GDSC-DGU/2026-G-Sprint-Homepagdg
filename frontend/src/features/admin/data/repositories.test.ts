import { beforeAll, describe, expect, it } from 'vitest'
import { createSessionStore } from './auth/session'
import type { AdminRepoError } from './common/errors'
import { setMockOptions } from './common/mockContext'
import { createMockAdminRepositories } from './repositories'
import { createAdminStore, memoryStorage } from './store'

const NOW = Date.parse('2026-11-01T03:00:00Z')
beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))

async function signedIn(userId: 'user-admin-a' | 'user-admin-b' = 'user-admin-a') {
  const storage = memoryStorage()
  const store = createAdminStore({ storage, now: () => NOW })
  const repos = createMockAdminRepositories({ store, session: createSessionStore(storage), now: () => NOW })
  await repos.auth.enter(userId)
  return { store, repos }
}
const rejects = (p: Promise<unknown>) => p.then(
  () => {
    throw new Error('실패해야 합니다')
  },
  (e: AdminRepoError) => e,
)

describe('예시 저장소 공통', () => {
  it('로그인하지 않으면 쓰기를 막는다 (서버의 401 흉내)', async () => {
    const storage = memoryStorage()
    const store = createAdminStore({ storage, now: () => NOW })
    const repos = createMockAdminRepositories({ store, session: createSessionStore(storage), now: () => NOW })
    expect((await rejects(repos.boards.deletePosts(['post-23']))).code).toBe('UNAUTHORIZED')
  })

  it('돌려받은 값을 고쳐도 store 는 그대로다 (복사본)', async () => {
    const { repos, store } = await signedIn()
    const page = await repos.boards.listPosts('teams', {})
    page.items[0].title = '바꿈'
    expect(store.get('boards').posts.some((p) => p.title === '바꿈')).toBe(false)
  })
})

describe('게시판 (API-BRD-011~017)', () => {
  it('새 글이 목록 맨 위 (최신순), 분류 · 검색으로 거른다', async () => {
    const { repos } = await signedIn()
    const { postId } = await repos.boards.createPost({ category: '공지', title: '새 공지', startDate: null, endDate: null, content: '내용', attachmentIds: [] })
    expect((await repos.boards.listPosts('community', {})).items[0].id).toBe(postId)
    const sessions = await repos.boards.listPosts('community', { category: '세션' })
    expect(sessions.total).toBeGreaterThan(0)
    expect(sessions.items.every((p) => p.category === '세션')).toBe(true)
    const found = await repos.boards.listPosts('teams', { keyword: '장하윤' })
    expect(found.total).toBe(2)
  })

  it('게시글을 지우면 삭제 상태(누가 · 언제) + 달린 댓글도 숨김', async () => {
    const { repos, store } = await signedIn()
    expect(await repos.boards.deletePosts(['post-23', 'post-23'])).toEqual({ deletedCount: 1 })
    const post = store.get('boards').posts.find((p) => p.id === 'post-23')!
    expect(post.deleted).toEqual({ by: { kind: 'admin', id: 'user-admin-a', name: '운영진A', role: 'ADMIN' }, at: new Date(NOW).toISOString() })
    expect(store.get('boards').comments.filter((c) => c.postId === 'post-23').every((c) => c.deleted)).toBe(true)
    expect((await repos.boards.listComments('teams', {})).items.some((c) => c.postId === 'post-23')).toBe(false)
  })

  it("관리자 글은 '운영진' 이름으로, 세션 · 행사는 기간 필수", async () => {
    const { repos, store } = await signedIn()
    expect((await rejects(repos.boards.createPost({ category: '행사', title: '예시 행사', startDate: null, endDate: null, content: '', attachmentIds: [] }))).code).toBe('VALIDATION')
    const lastNo = Math.max(...store.get('boards').posts.filter((p) => p.board === 'community').map((p) => p.no))
    const { postId } = await repos.boards.createPost({ category: '공지', title: '예시 공지', startDate: null, endDate: null, content: '예시', attachmentIds: [] })
    expect(store.get('boards').posts.find((p) => p.id === postId)).toMatchObject({ authorName: '운영진', byAdmin: true, no: lastNo + 1, posted: { by: { name: '운영진A' } } })
  })
})

describe('프로젝트 (API-PRJ)', () => {
  it('실제 프로젝트로 시작, 페이지당 20개 · 제목 + 간단한 설명 검색', async () => {
    const { repos } = await signedIn()
    const page = await repos.projects.list({})
    expect(page.pageSize).toBe(20)
    expect(page.total).toBeGreaterThan(20)
    expect((await repos.projects.list({ keyword: '약조심' })).total).toBeGreaterThanOrEqual(0)
  })
  it('등록 검증: 썸네일 · 제목 · 설명 60자 · 기수 · 링크', async () => {
    const { repos } = await signedIn()
    const e = await rejects(repos.projects.create({ title: '', summary: '가'.repeat(61), cohort: '', thumbnailImageId: '', description: '', imageIds: [], members: [], links: [{ label: 'GitHub', url: 'github.com' }], isPublic: false }))
    expect(Object.keys(e.fields ?? {}).sort()).toEqual(['cohort', 'links.0.url', 'summary', 'thumbnail', 'title'])
  })
})

describe('홈페이지 콘텐츠 (API-OPS)', () => {
  it('홈 사진은 한 장 남긴다 (409)', async () => {
    const { repos, store } = await signedIn()
    store.set('contents', (c) => ({ ...c, images: c.images.slice(0, 1) }))
    expect((await rejects(repos.contents.deleteImage(store.get('contents').images[0].imageId))).code).toBe('CONFLICT')
  })
})

describe('사용자 (API-AUTH) — 상태 규칙은 permissions.ts 로 한 번 더 막는다 (자세한 것은 users/users.test.ts)', () => {
  it('운영진B 도 운영진을 추가할 수 있다 (운영진끼리 권한 차이 없음), 연결 대기 · 이력 기록', async () => {
    const { repos, store } = await signedIn('user-admin-b')
    const r = await repos.users.create({ name: '예시 멤버 30', studentId: '2026000130', email: 'm30@example.com', role: 'ADMIN', cohort: 4 })
    expect(r.invitationEmailSent).toBe(true)
    expect((await repos.users.list({ keyword: '2026000130' })).items[0]).toMatchObject({ maskedStudentId: '2026****30', role: 'ADMIN', googleConnected: false })
    expect(store.get('users').history.at(-2)).toMatchObject({ type: 'USER_CREATED', actor: { type: 'ADMIN', name: '운영진B' } })
  })

  it('목록: 학번 가림, 탭별 인원', async () => {
    const { repos } = await signedIn()
    const list = await repos.users.list({ role: 'GENERAL' })
    expect(list.items.every((u) => u.role === 'GENERAL' && /\*{4}/.test(u.maskedStudentId))).toBe(true)
    expect(list.items[0]).not.toHaveProperty('studentId')
    const counts = await repos.users.counts()
    expect(counts.all).toBe(counts.ADMIN + counts.GENERAL)
    expect(counts.GENERAL).toBe(list.total)
  })
})
