import { describe, expect, it } from 'vitest'
import { createHttpTeamsRepository } from './httpRepository'
import { TeamsError, errorText } from './repository'
import type { PostInput, Viewer } from './types'

const ME: Viewer = { userId: 'user-1', name: '예시 멤버' }

interface Sent {
  method: string
  url: string
  token: string | null
  type: string | null
  body: unknown
}
type Reply = [status: number, json: unknown]
const good = (data: unknown, status = 200): Reply => [status, { success: true, data }]
const bad = (status: number, code: string): Reply => [status, { success: false, code, message: '서버의 짧은 말' }]

/** 차례대로 답하는 가짜 서버. 보낸 것을 sent 에 적는다 */
function setup(replies: Reply[] | ((s: Sent) => Reply), token: string | null = 'token-1') {
  const sent: Sent[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    const h = new Headers(init.headers)
    const s: Sent = { method: init.method ?? 'GET', url, token: h.get('Authorization'), type: h.get('Content-Type'), body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body }
    sent.push(s)
    const [status, json] = Array.isArray(replies) ? replies[sent.length - 1] : replies(s)
    return new Response(typeof json === 'string' ? json : JSON.stringify(json), { status })
  }) as unknown as typeof fetch
  return { sent, repo: createHttpTeamsRepository({ fetcher, getAccessToken: () => token }) }
}

const row = (extra: object = {}) => ({ postId: 'post_42', category: 'STUDY', title: '알고리즘 스터디 모집', content: '매주 화요일 저녁', authorName: '예시 작성자', recruitStatus: 'RECRUITING', startDate: '2026-11-05', endDate: '2026-11-20', parts: ['AI', 'BACKEND'], headcount: 4, createdAt: '2026-11-05T21:00:00+09:00', viewCount: 35, commentCount: 3, isEdited: true, ...extra })
const page = (content: object[], extra: object = {}) => good({ pinned: [], content, page: 0, size: 10, totalElements: content.length, totalPages: content.length ? 1 : 0, counts: { total: 12, recruiting: 4 }, ...extra })
const detail = (extra: object = {}) => ({ ...row(), board: 'TEAMS', isAdminPost: false, isMine: true, contactUrl: 'https://open.kakao.com/o/example', attachments: [{ fileId: 'file_31', fileName: '모집안내.pdf', size: 204800 }], ...extra })
const input = (extra: Partial<PostInput> = {}): PostInput => ({ category: '스터디', title: ' 제목 ', startDate: '2026-11-10', endDate: '2026-11-20', parts: [], headcount: null, contactUrl: null, content: ' 내용 ', attachmentIds: ['file_31'], ...extra })

const errorOf = async (p: Promise<unknown>): Promise<unknown> => {
  try {
    await p
  } catch (e) {
    return e
  }
  throw new Error('실패해야 합니다')
}
const teamsError = async (p: Promise<unknown>) => {
  const e = await errorOf(p)
  if (!(e instanceof TeamsError)) throw e
  return e
}

describe('팀원 찾기 실제 API (API-BRD-001~010)', () => {
  it('목록: 분류 · 모집 상태 · 파트 · 정렬 · 검색어를 API 값으로, 쪽은 0부터. 로그인 토큰은 붙이지 않는다', async () => {
    const { repo, sent } = setup([page([row(), row({ postId: 'post_41', category: '모르는 값', recruitStatus: 'CLOSED', parts: [], headcount: null })], { totalElements: 12, totalPages: 2 })])
    const r = await repo.list({ category: '스터디', status: '모집중', part: 'design', sort: 'deadline', q: '알고', page: 2 })
    const url = new URL(sent[0].url, 'http://x')
    expect([url.pathname, Object.fromEntries(url.searchParams)]).toEqual(['/api/v1/posts', { board: 'TEAMS', page: '1', category: 'STUDY', recruitStatus: 'RECRUITING', part: 'DESIGN', sort: 'DEADLINE', keyword: '알고' }])
    expect(sent[0].token).toBeNull()
    expect([r.total, r.page, r.pageCount, r.counts]).toEqual([12, 2, 2, { total: 12, open: 4 }])
    expect(r.items[0]).toMatchObject({ id: 'post_42', category: '스터디', content: '매주 화요일 저녁', status: '모집중', parts: ['backend', 'ai'], headcount: 4, views: 35, commentCount: 3, edited: true, isMine: false, author: { name: '예시 작성자', generation: null } })
    // 모르는 분류는 기타
    expect(r.items[1]).toMatchObject({ category: '기타', status: '마감', parts: [], headcount: null })
  })

  it('없는 쪽이면 마지막 쪽을, 글이 없으면 빈 1쪽을 준다', async () => {
    const { repo, sent } = setup((s) => (/page=98/.test(s.url) ? page([], { totalElements: 12, totalPages: 2 }) : page([row()], { totalElements: 12, totalPages: 2 })))
    expect((await repo.list({ page: 99 })).page).toBe(2)
    expect(sent.map((s) => new URL(s.url, 'http://x').searchParams.get('page'))).toEqual(['98', '1'])
    expect(await setup([page([])]).repo.list({ page: 1 })).toEqual({ items: [], total: 0, page: 1, pageCount: 1, counts: { total: 12, open: 4 } })
  })

  it('글 하나: 로그인 토큰을 붙인다. 조회수는 서버가 세므로 따로 부르지 않는다', async () => {
    const { repo, sent } = setup([good(detail())])
    expect(await repo.get('post_42', ME)).toMatchObject({ id: 'post_42', content: '매주 화요일 저녁', isMine: true, commentCount: 3, contactUrl: 'https://open.kakao.com/o/example', attachments: [{ id: 'file_31', name: '모집안내.pdf', size: 204800 }] })
    expect([sent[0].url, sent[0].token]).toEqual(['/api/v1/posts/post_42', 'Bearer token-1'])
    expect(repo.countView).toBeUndefined()
  })

  it('지운 글 · 없는 글 · 소식 게시판의 글', async () => {
    expect((await teamsError(setup([bad(410, 'POST_DELETED')]).repo.get('42', null))).code).toBe('DELETED')
    expect((await teamsError(setup([bad(404, 'NOT_FOUND')]).repo.get('42', null))).code).toBe('NOT_FOUND')
    expect((await teamsError(setup([good(detail({ board: 'COMMUNITY' }))]).repo.get('42', null))).code).toBe('NOT_FOUND')
    const { repo, sent } = setup([bad(404, 'NOT_FOUND')])
    expect((await teamsError(repo.get('a/b', null))).code).toBe('NOT_FOUND')
    expect(sent[0].url).toBe('/api/v1/posts/a%2Fb')
  })

  it('댓글: 100개가 넘으면 이어서 받는다', async () => {
    const c = (commentId: string, isPostAuthor = false) => ({ commentId, content: `댓글 ${commentId}`, authorName: '예시', isPostAuthor, createdAt: '2026-11-06T10:00:00+09:00' })
    const { repo, sent } = setup([good({ comments: [c('cmt_1')], page: 0, size: 100, totalElements: 101, totalPages: 2 }), good({ comments: [c('cmt_2', true)], page: 1, size: 100, totalElements: 101, totalPages: 2 })])
    expect((await repo.comments('42')).map((x) => [x.id, x.byOwner])).toEqual([
      ['cmt_1', false],
      ['cmt_2', true],
    ])
    expect(sent.map((s) => s.url)).toEqual(['/api/v1/posts/42/comments?page=0', '/api/v1/posts/42/comments?page=1'])
    expect(await setup([good({ comments: [], page: 0, size: 100, totalElements: 0, totalPages: 0 })]).repo.comments('42')).toEqual([])
  })

  it('글쓰기와 수정: 적은 칸을 모두 보낸다 (수정은 바꾸지 않은 칸도)', async () => {
    const { repo, sent } = setup([good({ postId: 'post_50' }, 201), good({ postId: 'post_50' })])
    expect(await repo.create(input({ parts: ['frontend'], headcount: 3, contactUrl: 'https://example.com' }), ME)).toEqual({ id: 'post_50' })
    expect(await repo.update('post_50', { ...input({ attachmentIds: [] }), status: '마감' }, ME)).toEqual({ id: 'post_50' })
    const same = { category: 'STUDY', title: '제목', content: '내용', startDate: '2026-11-10', endDate: '2026-11-20' }
    expect(sent.map((s) => [s.method, s.url, s.token, s.body])).toEqual([
      ['POST', '/api/v1/posts', 'Bearer token-1', { board: 'TEAMS', ...same, parts: ['FRONTEND'], headcount: 3, contactUrl: 'https://example.com', attachmentIds: ['file_31'] }],
      ['PUT', '/api/v1/posts/post_50', 'Bearer token-1', { ...same, parts: [], headcount: null, contactUrl: null, attachmentIds: [], recruitStatus: 'CLOSED' }],
    ])
  })

  it('삭제와 댓글 쓰기 (data 가 null 이어도 성공)', async () => {
    const { repo, sent } = setup([good({ commentId: 'cmt_7' }, 201), good(null)])
    await repo.addComment('42', ' 저도요 ', ME)
    await repo.remove('42', ME)
    expect(sent.map((s) => [s.method, s.url, s.body])).toEqual([
      ['POST', '/api/v1/posts/42/comments', { content: '저도요' }],
      ['DELETE', '/api/v1/posts/42', undefined],
    ])
  })

  it('첨부: 파일로 올리고(Content-Type 은 브라우저가), 내려받을 주소는 그때그때 받는다', async () => {
    const { repo, sent } = setup([good({ fileId: 'file_31', fileName: '계획.pdf', size: 1 }, 201), good({ downloadUrl: 'https://files.example.com/31?sig=1', expiresAt: '2026-11-08T18:35:00+09:00' })])
    const f = await repo.upload(new File(['x'], '계획.pdf', { type: 'application/pdf' }), ME)
    expect(f).toEqual({ id: 'file_31', name: '계획.pdf', size: 1 })
    expect(sent[0].type).toBeNull()
    expect(((sent[0].body as FormData).get('file') as File).name).toBe('계획.pdf')
    expect(await repo.fileUrl(f)).toBe('https://files.example.com/31?sig=1')
    expect([sent[1].url, sent[1].token]).toEqual(['/api/v1/files/file_31/download', null])
  })

  it('로그인이 끝났으면 서버에 묻지 않고, 서버가 401 을 주어도 같은 안내', async () => {
    const { repo, sent } = setup([bad(401, 'AUTH_REQUIRED')])
    for (const p of [() => repo.create(input(), null), () => repo.update('1', { ...input(), status: '모집중' }, null), () => repo.remove('1', null), () => repo.addComment('1', '댓글', null), () => repo.upload(new File(['x'], 'a.pdf'), null)]) expect((await teamsError(p())).code).toBe('UNAUTHORIZED')
    expect(sent).toHaveLength(0)
    expect((await teamsError(repo.remove('1', ME))).message).toMatch(/로그인 시간이 지났습니다/)
  })

  it('서버가 거절한 까닭을 화면 문장과 칸으로 바꾼다', async () => {
    const fail = (status: number, code: string) => teamsError(setup([bad(status, code)]).repo.update('1', { ...input(), status: '모집중' }, ME))
    expect((await fail(400, 'RECRUIT_PERIOD_ENDED')).fields?.endDate).toMatch(/마감일을 오늘이나 그 뒤로/)
    expect((await fail(400, 'INVALID_ATTACHMENT')).fields?.attachmentIds).toMatch(/다시 첨부/)
    expect((await fail(400, 'VALIDATION_FAILED')).message).toBe('입력한 내용을 확인해 주세요.')
    expect((await fail(403, 'NOT_AUTHOR')).code).toBe('NOT_AUTHOR')
    expect((await teamsError(setup([bad(400, 'INVALID_FILE')]).repo.upload(new File(['x'], 'a.exe'), ME))).message).toMatch(/PDF, JPG, PNG/)
  })

  it('모르는 실패는 서버 말을 그대로 보이지 않고 화면이 정한 문장을 쓴다', async () => {
    for (const reply of [bad(500, 'INTERNAL_ERROR'), bad(400, 'toString'), [502, '<html>'] as Reply, [200, { ok: 1 }] as Reply]) {
      const e = await errorOf(setup([reply]).repo.list({ page: 1 }))
      expect(e).not.toBeInstanceOf(TeamsError)
      expect(errorText(e, '잠시 후 다시 시도해 주세요.')).toBe('잠시 후 다시 시도해 주세요.')
    }
  })
})
