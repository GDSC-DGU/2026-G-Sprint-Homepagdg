import { beforeAll, describe, expect, it } from 'vitest'
import { EVENTS } from '@/content'
import { statusOf } from '@/features/teams/data/rules'
import { createSampleSeed, SAMPLE_ACCOUNTS } from '@/features/teams/data/sampleSeed'
import { createSessionStore } from '../auth/session'
import type { AdminRepoError } from '../common/errors'
import { setMockOptions } from '../common/mockContext'
import { createMockAdminRepositories } from '../repositories'
import { createAdminSeed } from '../seed'
import { createAdminStore, memoryStorage } from '../store'
import { validateCommunityPostInput } from './mockRepository'
import { createBoardsSeed } from './seed'
import type { CommunityPostInput } from './types'

const NOW = Date.parse('2026-11-01T03:00:00Z')
const TODAY = '2026-11-01'
beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))

/** sample: 예시 화면 seed (Community 회원 글 · 댓글까지 있는 쪽) */
async function signedIn(sample = false) {
  const storage = memoryStorage()
  const store = createAdminStore({ storage, now: () => NOW, seed: (ctx) => createAdminSeed({ ...ctx, sample }) })
  const repos = createMockAdminRepositories({ store, session: createSessionStore(storage), now: () => NOW })
  await repos.auth.enter('user-admin-b')
  return { store, repos }
}
const rejects = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('실패해야 합니다')
    },
    (e: AdminRepoError) => e,
  )
const input = (extra: Partial<CommunityPostInput> = {}): CommunityPostInput => ({ category: '공지', title: '예시 공지', startDate: null, endDate: null, content: '예시 내용', attachmentIds: [], ...extra })

describe('게시판 seed', () => {
  const seed = createBoardsSeed({ now: NOW })
  const sampleSeed = createBoardsSeed({ now: NOW, sample: true })
  const teams = seed.posts.filter((p) => p.board === 'teams')
  const community = seed.posts.filter((p) => p.board === 'community')

  it('Teams = 공개 팀원 찾기(/teams)와 같은 글 · 작성자(이름 · 기수) · 시각 · 조회수 · 파트 · 인원 · 댓글', () => {
    const pub = createSampleSeed(TODAY, NOW)
    const people = new Map(SAMPLE_ACCOUNTS.map((a) => [a.userId, a]))
    expect(teams.map((p) => p.id).sort()).toEqual(pub.posts.map((p) => p.id).sort())
    for (const p of pub.posts) {
      const mine = teams.find((x) => x.id === p.id)!
      const a = people.get(p.authorId)!
      expect(mine, p.id).toMatchObject({ title: p.title, content: p.content, createdAt: p.createdAt, views: p.views, parts: p.parts, headcount: p.headcount, authorName: a.name, authorGeneration: a.generation })
      expect(mine.recruitStatus, p.id).toBe(statusOf(p.endDate, p.closedByAuthor, TODAY))
      expect(seed.comments.filter((c) => c.postId === p.id).length, p.id).toBe(pub.comments.filter((c) => c.postId === p.id).length)
    }
  })

  it('Community = 지금 기수의 공개 일정(events.json)을 운영진 글로. 회원 글 · 댓글은 예시 화면에서만', () => {
    const generation = Math.max(...EVENTS.map((e) => e.generation ?? 0))
    for (const p of community) {
      expect(['공지', '세션', '행사']).toContain(p.category)
      expect(p).toMatchObject({ authorName: '운영진', byAdmin: true })
      expect(p.posted?.by.kind).toBe('admin')
      const e = EVENTS.find((x) => `cp-${x.id}` === p.id)!
      expect(e.generation, p.id).toBe(generation)
      if (p.category !== '공지') expect(p, p.id).toMatchObject({ title: e.title, startDate: e.date })
      expect(Date.parse(p.createdAt) <= NOW, p.id).toBe(true)
    }
    expect(community.length).toBeGreaterThan(3)
    expect(seed.comments.some((c) => c.board === 'community')).toBe(false)
    const members = sampleSeed.posts.filter((p) => p.board === 'community' && !p.byAdmin)
    expect(members.length).toBeGreaterThan(0)
    expect(members.every((p) => ['정보 공유', '기타'].includes(p.category))).toBe(true)
    expect(sampleSeed.comments.some((c) => c.board === 'community')).toBe(true)
  })

  it('작성자는 모두 사용자 목록에 있는 사람 (관리자 글은 운영진)', () => {
    for (const sample of [false, true]) {
      const all = createAdminSeed({ now: NOW, sample })
      const names = new Set(all.users.users.map((u) => `${u.name}|${u.cohort}`))
      for (const x of [...all.boards.posts, ...all.boards.comments]) {
        if ('byAdmin' in x && x.byAdmin) continue
        expect(names.has(`${x.authorName}|${x.authorGeneration}`), `${x.id} ${x.authorName}`).toBe(true)
      }
    }
  })

  it('번호는 게시판마다 오래된 글부터 1, 2, 3 …', () => {
    for (const list of [teams, community]) {
      const ordered = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      expect(ordered.map((p) => p.no)).toEqual(ordered.map((_, i) => i + 1))
    }
  })

  it('댓글은 글보다 늦게 쓰였고, 글과 같은 게시판이다', () => {
    const byId = new Map(sampleSeed.posts.map((p) => [p.id, p]))
    for (const c of sampleSeed.comments) {
      const post = byId.get(c.postId)!
      expect(post, c.id).toBeDefined()
      expect(c.board, c.id).toBe(post.board)
      expect(c.createdAt > post.createdAt, c.id).toBe(true)
    }
  })

  it('Teams 모집 상태: 종료일이 지나면 마감, 직접 마감한 글은 종료일 전에도 마감', () => {
    for (const p of teams) {
      if (p.endDate! < TODAY) expect(p.recruitStatus, p.id).toBe('마감')
    }
    expect(teams.some((p) => p.recruitStatus === '마감' && p.endDate! >= TODAY)).toBe(true)
    expect(teams.some((p) => p.recruitStatus === '모집중')).toBe(true)
  })
})

describe('게시글 목록 (F-BRD-009, API-BRD-011)', () => {
  it('최신순 10개씩 + 전체 개수', async () => {
    const { repos, store } = await signedIn()
    const page1 = await repos.boards.listPosts('teams', {})
    const teamsCount = store.get('boards').posts.filter((p) => p.board === 'teams').length
    expect(page1).toMatchObject({ page: 1, pageSize: 10, total: teamsCount, totalPages: Math.ceil(teamsCount / 10) })
    const times = page1.items.map((p) => p.createdAt)
    expect([...times].sort().reverse()).toEqual(times)
    const last = await repos.boards.listPosts('teams', { page: page1.totalPages })
    expect(last.items.length).toBe(teamsCount - (page1.totalPages - 1) * 10)
  })

  it('관리자 목록은 공지도 고정하지 않고 최신순 (공지 고정은 공개 목록 API-BRD-001 에서만)', async () => {
    const { repos } = await signedIn(true)
    const p1 = await repos.boards.listPosts('community', {})
    const times = p1.items.map((p) => p.createdAt)
    expect([...times].sort().reverse()).toEqual(times)
    expect(p1.items).toHaveLength(10)
  })

  it('분류 + 검색어를 함께 적용, 검색 범위는 제목 · 내용 · 작성자', async () => {
    const { repos } = await signedIn()
    const sessions = await repos.boards.listPosts('community', { category: '세션', keyword: '파트 세션' })
    expect(sessions.total).toBeGreaterThan(0)
    expect(sessions.items.every((p) => p.category === '세션' && p.title.includes('파트 세션'))).toBe(true)
    // 작성자 이름 (한 사람이 쓴 글 여러 개)
    const byAuthor = await repos.boards.listPosts('teams', { keyword: '박지호' })
    expect(byAuthor.total).toBeGreaterThan(1)
    expect(byAuthor.items.every((p) => p.authorName === '박지호')).toBe(true)
    // 내용
    const byContent = await repos.boards.listPosts('teams', { keyword: '디스코드' })
    expect(byContent.total).toBeGreaterThan(2)
    expect(byContent.items.every((p) => `${p.title}${p.content}`.includes('디스코드'))).toBe(true)
    // 관리자 글은 '운영진'으로만 찾힌다 (관리자 개인 이름으로는 안 찾힘, F-TEM-003 2)
    expect((await repos.boards.listPosts('community', { keyword: '운영진' })).items.every((p) => p.byAdmin)).toBe(true)
    expect((await repos.boards.listPosts('community', { keyword: '운영진A' })).total).toBe(0)
    expect((await repos.boards.listPosts('teams', { keyword: '없는 검색어' })).total).toBe(0)
  })

  it('댓글 수는 살아 있는 댓글만 센다', async () => {
    const { repos, store } = await signedIn()
    const before = (await repos.boards.listPosts('teams', { keyword: '분실물 찾기 앱' })).items[0]
    expect(before.commentCount).toBe(3)
    const commentId = store.get('boards').comments.find((c) => c.postId === before.id)!.id
    await repos.boards.deleteComments([commentId])
    expect((await repos.boards.listPosts('teams', { keyword: '분실물 찾기 앱' })).items[0].commentCount).toBe(2)
  })
})

describe('게시글 · 댓글 삭제 (F-BRD-009 · 004, API-BRD-013 · 014)', () => {
  it('선택 삭제: 삭제 상태로만 바꾸고(누가 · 언제), 없거나 이미 지운 id 는 건너뛴다. 빈 선택은 400', async () => {
    const { repos, store } = await signedIn()
    const before = store.get('boards').posts.length
    expect(await repos.boards.deletePosts(['cp-4th-ot', 'cp-4th-git', '없는-글'])).toEqual({ deletedCount: 2 })
    const posts = store.get('boards').posts
    expect(posts).toHaveLength(before)
    expect(posts.find((p) => p.id === 'cp-4th-ot')?.deleted).toEqual({ by: { kind: 'admin', id: 'user-admin-b', name: '운영진B', role: 'ADMIN' }, at: new Date(NOW).toISOString() })
    // 다시 지워도 셈에 들어가지 않는다
    expect(await repos.boards.deletePosts(['cp-4th-ot'])).toEqual({ deletedCount: 0 })
    const empty = await rejects(repos.boards.deletePosts([]))
    expect([empty.code, empty.message]).toEqual(['VALIDATION', '삭제할 글을 선택해 주세요.'])
    expect((await rejects(repos.boards.deleteComments([]))).message).toBe('삭제할 댓글을 선택해 주세요.')
  })

  it('지운 글은 목록 · 전체 개수에서 빠지고, 달린 댓글도 댓글 목록에서 빠진다', async () => {
    const { repos } = await signedIn()
    const total = (await repos.boards.listPosts('teams', {})).total
    const comments = (await repos.boards.listComments('teams', { pageSize: 100 })).items
    expect(comments.some((c) => c.postId === 'post-23')).toBe(true)
    await repos.boards.deletePosts(['post-23'])
    expect((await repos.boards.listPosts('teams', {})).total).toBe(total - 1)
    const after = await repos.boards.listComments('teams', { pageSize: 100 })
    expect(after.items.some((c) => c.postId === 'post-23')).toBe(false)
    expect(after.total).toBe(comments.length - comments.filter((c) => c.postId === 'post-23').length)
  })

  it('댓글 목록은 최신순 10개씩, 게시글 제목을 함께 준다. 삭제는 상태만 바꾼다', async () => {
    const { repos, store } = await signedIn()
    const page = await repos.boards.listComments('teams', {})
    expect(page.pageSize).toBe(10)
    expect(page.totalPages).toBeGreaterThan(1)
    const times = page.items.map((c) => c.createdAt)
    expect([...times].sort().reverse()).toEqual(times)
    const titles = new Map(store.get('boards').posts.map((p) => [p.id, p.title]))
    expect(page.items.every((c) => c.postTitle === titles.get(c.postId))).toBe(true)
    const ids = page.items.slice(0, 2).map((c) => c.id)
    expect(await repos.boards.deleteComments(ids)).toEqual({ deletedCount: 2 })
    expect(store.get('boards').comments.filter((c) => ids.includes(c.id)).every((c) => c.deleted?.by.kind === 'admin')).toBe(true)
    expect((await repos.boards.listComments('teams', {})).total).toBe(page.total - 2)
  })

  it('댓글 검색: 내용 · 작성자 (API-BRD-012 keyword)', async () => {
    const { repos, store } = await signedIn()
    const one = store.get('boards').comments.find((c) => c.board === 'teams')!
    const byAuthor = await repos.boards.listComments('teams', { keyword: one.authorName, pageSize: 100 })
    expect(byAuthor.total).toBeGreaterThan(0)
    expect(byAuthor.items.every((c) => c.authorName === one.authorName || c.content.includes(one.authorName))).toBe(true)
    const word = one.content.slice(0, 6)
    expect((await repos.boards.listComments('teams', { keyword: word })).items.some((c) => c.id === one.id)).toBe(true)
    expect((await repos.boards.listComments('teams', { keyword: '없는 검색어' })).total).toBe(0)
  })
})

describe('관리자 게시글 작성 (F-BRD-010, API-BRD-015)', () => {
  it('입력 확인: 분류 · 제목 · 내용 필수, 세션 · 행사는 기간 필수 + 종료일 ≥ 시작일, 첨부 2개까지', () => {
    expect(validateCommunityPostInput(input())).toEqual({})
    expect(Object.keys(validateCommunityPostInput(input({ title: ' ', content: '' }))).sort()).toEqual(['content', 'title'])
    expect(Object.keys(validateCommunityPostInput(input({ category: '세션' }))).sort()).toEqual(['endDate', 'startDate'])
    expect(validateCommunityPostInput(input({ category: '행사', startDate: '2026-11-10', endDate: '2026-11-09' }))).toEqual({ endDate: '종료일은 시작일이나 그 뒤로 선택해 주세요.' })
    expect(validateCommunityPostInput(input({ category: '행사', startDate: '2026-11-10', endDate: '2026-11-10' }))).toEqual({})
    // 공지 · 정보 공유 · 기타는 기간 없이
    expect(validateCommunityPostInput(input({ category: '기타' }))).toEqual({})
    expect(validateCommunityPostInput(input({ attachmentIds: ['a', 'b'] }))).toEqual({})
    expect(validateCommunityPostInput(input({ attachmentIds: ['a', 'b', 'c'] }))).toHaveProperty('attachments')
    // 제목 100자 · 내용 1,000자 (API-BRD-015 의 300byte · 3000byte 안)
    expect(validateCommunityPostInput(input({ title: '가'.repeat(100), content: '나'.repeat(1000) }))).toEqual({})
    expect(validateCommunityPostInput(input({ title: '가'.repeat(101), content: '나'.repeat(1001) }))).toEqual({
      title: '제목을 100자 이내로 입력해 주세요.',
      content: '내용을 1,000자 이내로 입력해 주세요.',
    })
  })

  it("'운영진' 이름으로 게시, 게시한 계정 기록, 기간은 세션 · 행사만 저장", async () => {
    const { repos, store } = await signedIn()
    const post = (id: string) => store.get('boards').posts.find((p) => p.id === id)!
    const { postId: notice } = await repos.boards.createPost(input({ startDate: '2026-11-10', endDate: '2026-11-11' }))
    expect(post(notice)).toMatchObject({ board: 'community', authorName: '운영진', byAdmin: true, startDate: null, endDate: null, posted: { by: { name: '운영진B', role: 'ADMIN' } }, edited: null })
    const { postId: event } = await repos.boards.createPost(input({ category: '행사', title: '예시 행사', startDate: '2026-11-10', endDate: '2026-11-11' }))
    expect(post(event)).toMatchObject({ startDate: '2026-11-10', endDate: '2026-11-11' })
    const list = await repos.boards.listPosts('community', {})
    expect(list.items.slice(0, 2).map((p) => p.id).sort()).toEqual([notice, event].sort())
  })

  it('첨부파일: 올린 파일(PDF · JPG · PNG, 10MB 이하)을 게시글에 연결한다', async () => {
    const { repos, store } = await signedIn()
    const pdf = await repos.uploads.upload(new File(['예시'], '예시_자료.pdf', { type: 'application/pdf' }), 'postAttachment')
    const bad = await rejects(repos.uploads.upload(new File(['x'], 'a.gif', { type: 'image/gif' }), 'postAttachment'))
    expect(bad.message).toBe('PDF, JPG, PNG 파일을 선택해 주세요.')
    const { postId } = await repos.boards.createPost(input({ attachmentIds: [pdf.fileId] }))
    expect(store.get('boards').posts.find((p) => p.id === postId)?.attachments).toEqual([pdf])
    expect((await rejects(repos.boards.createPost(input({ attachmentIds: ['없는-파일'] })))).code).toBe('VALIDATION')
  })

  it('입력이 틀리면 칸별 오류 (서버 400 흉내)', async () => {
    const { repos } = await signedIn()
    const e = await rejects(repos.boards.createPost(input({ category: '세션', title: '', content: '' })))
    expect(e.code).toBe('VALIDATION')
    expect(Object.keys(e.fields ?? {}).sort()).toEqual(['content', 'endDate', 'startDate', 'title'])
  })
})

describe('관리자 게시글 수정 (F-BRD-010, API-BRD-016 · 017)', () => {
  it('운영진 글만: 회원 글은 403, 없거나 지운 글은 404', async () => {
    const { repos } = await signedIn(true)
    const detail = await repos.boards.getPost('cp-4th-ot')
    expect(detail).toMatchObject({ id: 'cp-4th-ot', byAdmin: true, posted: { name: expect.stringMatching(/^운영진/) }, edited: null })
    expect(detail.content.length).toBeGreaterThan(0)
    const member = (await repos.boards.listPosts('community', { category: '정보 공유' })).items[0]
    // 회원 글은 읽기만 한다 (댓글의 원문 보기)
    expect(await repos.boards.getPost(member.id)).toMatchObject({ id: member.id, byAdmin: false, posted: null })
    expect((await rejects(repos.boards.updatePost(member.id, input()))).code).toBe('FORBIDDEN')
    expect((await rejects(repos.boards.getPost('없는-글'))).code).toBe('NOT_FOUND')
    await repos.boards.deletePosts(['cp-4th-ot'])
    expect((await rejects(repos.boards.getPost('cp-4th-ot'))).code).toBe('NOT_FOUND')
  })

  it("분류 · 제목 · 기간 · 내용 · 첨부를 바꾸고 '수정됨'(수정한 계정 · 시각), 게시한 계정 · 작성 시각은 그대로", async () => {
    const { repos, store } = await signedIn()
    const before = store.get('boards').posts.find((p) => p.id === 'cp-4th-ot')!
    const pdf = await repos.uploads.upload(new File(['예시'], '예시_자료.pdf', { type: 'application/pdf' }), 'postAttachment')
    await repos.boards.updatePost('cp-4th-ot', input({ category: '행사', title: '예시 행사로 바꿈', startDate: '2026-11-20', endDate: '2026-11-21', content: '바꾼 내용', attachmentIds: [pdf.fileId] }))
    const after = store.get('boards').posts.find((p) => p.id === 'cp-4th-ot')!
    expect(after).toMatchObject({ category: '행사', title: '예시 행사로 바꿈', startDate: '2026-11-20', endDate: '2026-11-21', content: '바꾼 내용', attachments: [pdf], createdAt: before.createdAt, posted: before.posted })
    expect(after.edited).toEqual({ by: { kind: 'admin', id: 'user-admin-b', name: '운영진B', role: 'ADMIN' }, at: new Date(NOW).toISOString() })
    // 첨부는 최종 목록 전체: 이미 붙은 파일은 다시 올리지 않아도 남는다, 빼면 빠진다
    await repos.boards.updatePost('cp-4th-ot', input({ attachmentIds: [pdf.fileId] }))
    expect(store.get('boards').posts.find((p) => p.id === 'cp-4th-ot')!.attachments).toEqual([pdf])
    await repos.boards.updatePost('cp-4th-ot', input())
    expect(store.get('boards').posts.find((p) => p.id === 'cp-4th-ot')!).toMatchObject({ attachments: [], startDate: null, endDate: null })
    expect((await rejects(repos.boards.updatePost('cp-4th-ot', input({ title: '' })))).code).toBe('VALIDATION')
    expect((await repos.boards.listPosts('community', { keyword: '예시 공지' })).items[0].edited).not.toBeNull()
  })
})
