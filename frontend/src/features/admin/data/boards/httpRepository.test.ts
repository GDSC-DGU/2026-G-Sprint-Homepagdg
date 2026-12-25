import { describe, expect, it, vi } from 'vitest'
import { AdminRepoError } from '../common/errors'
import { createHttpBoardsRepository } from './httpRepository'
import type { CommunityPostInput } from './types'

const BASE = '/api/v1/admin'
type Reply = [number, unknown]
const ok = (data: unknown, status = 200): Reply => [status, { success: true, data }]
const fail = (status: number, code: string, message = '서버의 짧은 말'): Reply => [status, { success: false, code, message }]
const post = (n: number, x: object = {}) => ({
  postId: `post_${n}`,
  board: 'TEAMS',
  category: 'GROUP',
  title: `예시 글 ${n}`,
  content: '예시 내용',
  authorName: '예시 멤버 01',
  isAdminPost: false,
  recruitStatus: 'RECRUITING',
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  parts: ['DESIGN', 'FRONTEND'],
  headcount: 4,
  viewCount: 7,
  commentCount: 2,
  createdAt: '2026-12-01T10:00:00+09:00',
  createdBy: null,
  updatedAt: null,
  updatedBy: null,
  attachments: [{ fileId: 'file_1', fileName: '모집안내.pdf', size: 1024 }],
  ...x,
})
const news = (n: number, x: object = {}) => post(n, { board: 'COMMUNITY', category: 'SESSION', authorName: '운영진', isAdminPost: true, recruitStatus: null, parts: [], headcount: null, createdBy: '운영진A', ...x })
const comment = (n: number) => ({ commentId: `comment_${n}`, postId: 'post_1', postTitle: '예시 글 1', content: `예시 댓글 ${n}`, authorName: '예시 멤버 02', createdAt: '2026-12-02T10:00:00+09:00' })

/** 서버 흉내. reply 가 없으면 all 을 쪽으로 나눠 주고, 삭제는 보낸 개수를 돌려준다 */
function server({ all = [], reply }: { all?: object[]; reply?: (method: string, path: string, nth: number) => Reply | undefined } = {}) {
  const calls: { method: string; path: string; auth?: string; body?: Record<string, unknown> }[] = []
  const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const url = new URL(String(input), 'https://gdg.example')
    const path = `${url.pathname}${url.search}`.replace(BASE, '')
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined
    calls.push({ method, path: decodeURIComponent(path.replaceAll('+', ' ')), auth: ((init?.headers ?? {}) as Record<string, string>).Authorization, ...(body && { body }) })
    let r = reply?.(method, path, calls.length)
    if (!r && method === 'GET') {
      const [page, size] = [Number(url.searchParams.get('page')), Number(url.searchParams.get('size'))]
      r = ok({ content: all.slice(page * size, (page + 1) * size), page, size, totalElements: all.length, totalPages: Math.ceil(all.length / size) })
    }
    if (!r && method === 'DELETE') r = ok({ deletedCount: Object.values(body ?? {}).flat().length })
    const [status, json] = r ?? ok({ postId: 'post_9' }, method === 'POST' ? 201 : 200)
    return new Response(JSON.stringify(json), { status })
  }) as unknown as typeof fetch
  const onChange = vi.fn()
  return { calls, onChange, repo: createHttpBoardsRepository({ fetcher, getAccessToken: () => 'token-1', onChange }) }
}
const rejects = async (p: Promise<unknown>) => {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  )
  expect(e).toBeInstanceOf(AdminRepoError)
  return e as AdminRepoError
}
const input = (x: Partial<CommunityPostInput> = {}): CommunityPostInput => ({ category: '정보 공유', title: ' 예시 소식 ', content: ' 예시 내용 ', startDate: null, endDate: null, attachmentIds: [], ...x })
const many = (n: number) => Array.from({ length: n }, (_, i) => post(i))
const ids = (n: number) => many(n).map((p) => p.postId)

describe('게시판 http 저장소 (VITE_ADMIN_BOARDS=live)', () => {
  it('글 목록 (BRD-011): 고른 조건만 API 값으로 보내고, 쪽은 0부터 센다', async () => {
    const { repo, calls } = server({ all: many(3) })
    expect(await repo.listPosts('teams', { category: '소모임', keyword: ' 예시 ', page: 1, pageSize: 2 })).toMatchObject({ total: 3, page: 1, pageSize: 2, totalPages: 2, items: [{ id: 'post_0' }, { id: 'post_1' }] })
    expect(calls[0]).toEqual({ method: 'GET', path: '/posts?board=TEAMS&category=GROUP&keyword=예시&page=0&size=2', auth: 'Bearer token-1' })
    await repo.listPosts('community', { category: '공지' })
    expect(calls[1].path).toBe('/posts?board=COMMUNITY&category=NOTICE&page=0&size=10')
  })

  it('글: 화면 말로 바꾼다. 회원 글은 처리한 운영진이 없고, 운영진 글은 게시한 사람과 고친 사람이 있다', async () => {
    const { repo, calls } = server({ reply: (_, path) => ok(path.endsWith('_1') ? post(1) : news(2, { updatedAt: '2026-12-03T09:00:00+09:00', updatedBy: '운영진B' })) })
    expect(await repo.getPost('post_1')).toEqual({
      id: 'post_1',
      board: 'teams',
      category: '소모임',
      title: '예시 글 1',
      content: '예시 내용',
      authorName: '예시 멤버 01',
      byAdmin: false,
      recruitStatus: '모집중',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      parts: ['frontend', 'design'],
      headcount: 4,
      views: 7,
      commentCount: 2,
      attachments: [{ fileId: 'file_1', url: '', name: '모집안내.pdf', type: '', size: 1024 }],
      createdAt: '2026-12-01T10:00:00+09:00',
      posted: null,
      edited: null,
    })
    expect(await repo.getPost('post/2')).toMatchObject({ board: 'community', category: '세션', byAdmin: true, recruitStatus: null, posted: { name: '운영진A', at: '2026-12-01T10:00:00+09:00' }, edited: { name: '운영진B', at: '2026-12-03T09:00:00+09:00' } })
    expect(calls[1].path).toBe('/posts/post/2')
  })

  it('댓글 목록 (BRD-012)', async () => {
    const { repo, calls } = server({ all: [comment(1)] })
    expect((await repo.listComments('community', { keyword: '예시' })).items).toEqual([{ id: 'comment_1', board: 'community', postId: 'post_1', postTitle: '예시 글 1', authorName: '예시 멤버 02', content: '예시 댓글 1', createdAt: '2026-12-02T10:00:00+09:00' }])
    expect(calls[0].path).toBe('/comments?board=COMMUNITY&keyword=예시&page=0&size=10')
  })

  it('아무것도 없으면 1쪽, 줄어든 목록의 뒤쪽을 열면 마지막 쪽을 다시 받는다', async () => {
    expect(await server().repo.listPosts('teams', { page: 3 })).toMatchObject({ items: [], total: 0, page: 1, totalPages: 1 })
    const { repo, calls } = server({ all: many(12) })
    expect(await repo.listPosts('teams', { page: 5 })).toMatchObject({ page: 2, items: [{ id: 'post_10' }, { id: 'post_11' }] })
    expect(calls).toHaveLength(2)
  })

  it('전부 선택: 100개가 넘으면 나눠 받아 하나로 준다', async () => {
    const { repo, calls } = server({ all: many(230) })
    const all = await repo.listPosts('teams', { page: 1, pageSize: 230 })
    expect(all).toMatchObject({ total: 230, page: 1, pageSize: 230, totalPages: 1 })
    expect(new Set(all.items.map((p) => p.id)).size).toBe(230)
    expect(calls.map((c) => c.path.split('TEAMS&')[1])).toEqual(['page=0&size=100', 'page=1&size=100', 'page=2&size=100'])
  })

  it('삭제 (BRD-013 · 014): 100개씩 나눠 보내고 지운 수를 더한다. 목록은 한 번만 다시 받는다', async () => {
    const { repo, calls, onChange } = server()
    expect(await repo.deletePosts(ids(130))).toEqual({ deletedCount: 130 })
    expect(calls.map((c) => [c.method, c.path, Object.values(c.body ?? {}).flat().length])).toEqual([
      ['DELETE', '/posts', 100],
      ['DELETE', '/posts', 30],
    ])
    expect(await repo.deleteComments(['comment_1'])).toEqual({ deletedCount: 1 })
    expect(calls[2]).toMatchObject({ path: '/comments', body: { commentIds: ['comment_1'] } })
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('나눠 지우다 도중에 실패해도, 그때까지 지운 것이 목록에서 빠지게 다시 받는다', async () => {
    const { repo, onChange } = server({ reply: (_, __, nth) => (nth === 2 ? fail(500, 'INTERNAL_ERROR') : undefined) })
    await rejects(repo.deletePosts(ids(130)))
    expect(onChange).toHaveBeenCalledTimes(1)
    const first = server({ reply: () => fail(403, 'FORBIDDEN') })
    expect(await rejects(first.repo.deletePosts(['post_1']))).toMatchObject({ code: 'FORBIDDEN', message: '운영진만 사용할 수 있습니다.' })
    expect(first.onChange).not.toHaveBeenCalled()
  })

  it('소식 쓰기 (BRD-015) · 수정 (BRD-017): 분류는 API 값으로, 앞뒤 공백은 지워서', async () => {
    const { repo, calls, onChange } = server()
    expect(await repo.createPost(input())).toEqual({ postId: 'post_9' })
    expect(await repo.updatePost('post_9', input({ category: '행사', startDate: '2026-12-10', endDate: '2026-12-11' }))).toEqual({ postId: 'post_9' })
    expect(calls.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['POST', '/posts', { category: 'INFO', title: '예시 소식', content: '예시 내용', startDate: null, endDate: null, attachmentIds: [] }],
      ['PUT', '/posts/post_9', { category: 'EVENT', title: '예시 소식', content: '예시 내용', startDate: '2026-12-10', endDate: '2026-12-11', attachmentIds: [] }],
    ])
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('실패: 아는 코드는 화면 문장으로, 입력칸이 있으면 그 칸 아래에', async () => {
    const at = async (r: Reply) => rejects(server({ reply: () => r }).repo.updatePost('post_1', input()))
    expect(await at(fail(404, 'NOT_FOUND'))).toMatchObject({ code: 'NOT_FOUND', message: '글을 찾을 수 없습니다.' })
    expect(await at(fail(410, 'POST_DELETED'))).toMatchObject({ code: 'NOT_FOUND', message: '글을 찾을 수 없습니다.' })
    expect(await at(fail(403, 'MEMBER_POST'))).toMatchObject({ code: 'FORBIDDEN', message: '운영진이 쓴 글만 수정할 수 있습니다. 회원 글은 삭제만 할 수 있습니다.' })
    expect(await at(fail(400, 'PERIOD_REQUIRED'))).toMatchObject({ code: 'VALIDATION', fields: { startDate: '시작일과 종료일을 선택해 주세요.' } })
    expect(await at(fail(400, 'INVALID_ATTACHMENT'))).toMatchObject({ code: 'VALIDATION', fields: { attachments: '올린 첨부파일을 찾을 수 없습니다. 다시 올려 주세요.' } })
    expect(await at(fail(401, 'AUTH_REQUIRED'))).toMatchObject({ code: 'UNAUTHORIZED', message: '로그인이 끝났습니다. 다시 로그인해 주세요.' })
    // 모르는 코드는 서버 문장 그대로
    expect(await at(fail(409, 'SOMETHING_NEW'))).toMatchObject({ code: 'CONFLICT', message: '서버의 짧은 말' })
  })
})
