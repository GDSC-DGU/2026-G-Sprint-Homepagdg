import { TEAMS_ERRORS } from '@/content/teams'
import { kstToday } from '@/lib/date'
import { TeamsError, type TeamsRepository } from './repository'
import { statusOf } from './rules'
import type { Attachment, ListPage, ListQuery, PostInput, TeamPost, TeamsCategory, Viewer } from './types'

/**
 * 실제 서버의 팀원 찾기 게시판 (docs/api/openapi.yaml API-BRD-001~005 · 007~010, board 는 늘 TEAMS). VITE_TEAMS=live 일 때 쓴다.
 * 주소: {baseUrl}/v1/posts ... (baseUrl 기본 '/api'). 글 하나 읽기와 쓰기에는 로그인한 회원의 access token 을 Authorization: Bearer 로 붙인다.
 * 쪽 번호는 화면은 1부터, API 는 0부터 센다. id 는 API 는 숫자, 화면은 글자다.
 *
 * 명세에 없어서 못 하는 것 (can 이 false → 화면이 칸을 숨긴다): 모집 파트 · 인원 · 연락 링크, 정렬.
 * 명세에 생기면 여기서 주고받고 can 을 true 로 바꾼다. 목록의 본문 한 줄 · 첨부 표시, 작성자 기수, 이전 · 다음 글도 API 가 주지 않는다.
 */
export interface TeamsHttpOptions {
  baseUrl?: string
  fetcher?: typeof fetch
  /** 부를 때마다 읽는다 (로그인 전이면 null) */
  getAccessToken: () => string | null
  now?: () => number
}

/**
 * 분류의 API 값. 명세에는 STUDY 만 예시로 나오고 나머지는 적혀 있지 않다.
 * 백엔드(게시판 담당)와 맞춘 뒤에 VITE_TEAMS 를 켠다: 값이 다르면 거르기와 글쓰기를 서버가 거절한다.
 */
export const CATEGORY_CODE = { 프로젝트: 'PROJECT', 스터디: 'STUDY', 소모임: 'GROUP', 공모전: 'CONTEST', 기타: 'ETC' } as const satisfies Record<TeamsCategory, string>
const categoryOf = (code: string): TeamsCategory => (Object.keys(CATEGORY_CODE) as TeamsCategory[]).find((c) => CATEGORY_CODE[c] === code) ?? '기타'

interface ApiPost {
  postId: number
  category: string
  title: string
  authorName: string
  recruitStatus: 'RECRUITING' | 'CLOSED'
  startDate: string
  endDate: string
  createdAt: string
  viewCount: number
  isEdited: boolean
}
interface ApiPage {
  totalElements: number
  totalPages: number
}
type ApiList = ApiPage & { content: (ApiPost & { commentCount: number })[] }
type ApiDetail = ApiPost & { board: 'TEAMS' | 'COMMUNITY'; content: string; isMine: boolean; attachments: ApiFile[] | null }
type ApiComments = ApiPage & { comments: { commentId: number; content: string; authorName: string; createdAt: string }[] }
interface ApiFile {
  fileId: number
  fileName: string
  size: number
}

/** 서버의 오류 코드 → 화면에 보일 오류. 여기 없는 것(서버 오류 · 연결 끊김)은 화면이 하던 일에 맞는 문장을 쓴다 (errorText 의 fallback) */
const KNOWN: Record<string, () => TeamsError> = {
  UNAUTHORIZED: () => new TeamsError('UNAUTHORIZED', TEAMS_ERRORS.signedOut),
  NOT_AUTHOR: () => new TeamsError('NOT_AUTHOR', TEAMS_ERRORS.notAuthor),
  NOT_FOUND: () => new TeamsError('NOT_FOUND', TEAMS_ERRORS.notFound),
  POST_DELETED: () => new TeamsError('DELETED', TEAMS_ERRORS.deleted),
  VALIDATION_ERROR: () => new TeamsError('INVALID', TEAMS_ERRORS.invalid),
  RECRUIT_PERIOD_ENDED: () => new TeamsError('INVALID', TEAMS_ERRORS.reopen, { fields: { endDate: TEAMS_ERRORS.reopen } }),
  INVALID_ATTACHMENT: () => new TeamsError('INVALID', TEAMS_ERRORS.reattach, { fields: { attachmentIds: TEAMS_ERRORS.reattach } }),
  INVALID_FILE: () => new TeamsError('INVALID', TEAMS_ERRORS.fileRejected),
  FILE_NOT_FOUND: () => new TeamsError('NOT_FOUND', TEAMS_ERRORS.fileGone),
}

export function createHttpTeamsRepository({ baseUrl = '/api', fetcher = (...args) => fetch(...args), getAccessToken, now = () => Date.now() }: TeamsHttpOptions): TeamsRepository {
  /** as: 'member' 면 로그인 토큰을 붙인다. body 가 FormData 면 파일 올리기 */
  const call = async <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, { as = 'anyone', body }: { as?: 'anyone' | 'member'; body?: unknown } = {}): Promise<T> => {
    const token = as === 'member' ? getAccessToken() : null
    const isFile = body instanceof FormData
    const res = await fetcher(`${baseUrl}/v1${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        // 파일은 브라우저가 구분자까지 넣어 Content-Type 을 정한다
        ...(body === undefined || isFile ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
    })
    const json: unknown = await res.json().catch(() => null)
    if (res.ok && isObject(json) && json.success === true) return json.data as T
    const code = isObject(json) && typeof json.code === 'string' ? json.code : res.status === 401 ? 'UNAUTHORIZED' : ''
    throw (Object.hasOwn(KNOWN, code) ? KNOWN[code]() : new Error(`게시판 API ${method} ${path}: ${res.status} ${code}`))
  }

  /** 로그인 확인. 끝났으면 서버에 묻지 않는다 */
  const signedIn = (me: Viewer | null) => {
    if (!me) throw KNOWN.UNAUTHORIZED()
  }

  const toPost = (p: ApiPost): Omit<TeamPost, 'content' | 'attachments' | 'commentCount' | 'isMine'> => ({
    id: String(p.postId),
    category: categoryOf(p.category),
    title: p.title,
    author: { name: p.authorName, generation: null },
    createdAt: p.createdAt,
    edited: p.isEdited,
    views: p.viewCount,
    startDate: p.startDate,
    endDate: p.endDate,
    // 서버는 0시에 한꺼번에 마감한다. 그 일이 늦어도 지난 글이 '모집 중'으로 보이지 않게 날짜로도 본다
    status: statusOf(p.endDate, p.recruitStatus === 'CLOSED', kstToday(new Date(now()))),
    parts: [],
    headcount: null,
    contactUrl: null,
  })
  const toFile = (f: ApiFile): Attachment => ({ id: String(f.fileId), name: f.fileName, size: f.size })

  const list = async (q: ListQuery): Promise<ListPage> => {
    const p = new URLSearchParams({ board: 'TEAMS', page: String(q.page - 1) })
    if (q.category) p.set('category', CATEGORY_CODE[q.category])
    if (q.status) p.set('recruitStatus', q.status === '마감' ? 'CLOSED' : 'RECRUITING')
    if (q.q) p.set('keyword', q.q)
    const r = await call<ApiList>('GET', `/posts?${p}`)
    const pageCount = Math.max(1, r.totalPages)
    // 없는 쪽(?page=99, 글이 지워져 줄어든 끝 쪽)이면 마지막 쪽을 준다
    if (q.page > pageCount) return list({ ...q, page: pageCount })
    return {
      items: r.content.map((x) => ({ ...toPost(x), content: '', attachments: [], commentCount: x.commentCount, isMine: false })),
      total: r.totalElements,
      page: q.page,
      pageCount,
    }
  }

  /** 글쓰기 · 수정이 함께 보내는 칸 */
  const bodyOf = (x: PostInput) => ({
    category: CATEGORY_CODE[x.category],
    title: x.title.trim(),
    content: x.content.trim(),
    startDate: x.startDate,
    endDate: x.endDate,
    attachmentIds: x.attachmentIds.map(Number),
  })

  return {
    can: { terms: false, sorts: false },

    list,

    /** 숫자만 주는 API 가 없어 목록의 전체 개수를 두 번 읽는다 */
    summary: async () => {
      const [all, open] = await Promise.all([list({ page: 1 }), list({ page: 1, status: '모집중' })])
      return { total: all.total, open: open.total }
    },

    adjacent: async () => ({ prev: null, next: null }),

    get: async (id) => {
      // 글자가 섞인 주소(/teams/abc)와 소식 게시판의 글은 여기서는 없는 글이다
      if (!/^\d+$/.test(id)) throw KNOWN.NOT_FOUND()
      const p = await call<ApiDetail>('GET', `/posts/${id}`, { as: 'member' })
      if (p.board !== 'TEAMS') throw KNOWN.NOT_FOUND()
      return { ...toPost(p), content: p.content, attachments: (p.attachments ?? []).map(toFile), commentCount: null, isMine: p.isMine }
    },

    /** 100개씩 준다. 댓글이 그보다 많은 글은 드물어 끝까지 이어서 받는다 */
    comments: async (postId) => {
      const all: ApiComments['comments'] = []
      for (let page = 0, pages = 1; page < pages; page++) {
        const r = await call<ApiComments>('GET', `/posts/${postId}/comments?page=${page}`)
        all.push(...r.comments)
        pages = r.totalPages
      }
      return all.map((c) => ({ id: String(c.commentId), postId, author: { name: c.authorName, generation: null }, byOwner: false, content: c.content, createdAt: c.createdAt }))
    },

    fileUrl: async (file) => (await call<{ downloadUrl: string }>('GET', `/files/${file.id}/download`)).downloadUrl,

    upload: async (file, me) => {
      signedIn(me)
      const body = new FormData()
      body.append('file', file)
      return toFile(await call<ApiFile>('POST', '/files', { as: 'member', body }))
    },

    create: async (input, me) => {
      signedIn(me)
      const r = await call<{ postId: number }>('POST', '/posts', { as: 'member', body: { board: 'TEAMS', ...bodyOf(input) } })
      return { id: String(r.postId) }
    },

    update: async (id, input, me) => {
      signedIn(me)
      await call('PUT', `/posts/${id}`, { as: 'member', body: { ...bodyOf(input), recruitStatus: input.status === '마감' ? 'CLOSED' : 'RECRUITING' } })
      return { id }
    },

    remove: async (id, me) => {
      signedIn(me)
      await call('DELETE', `/posts/${id}`, { as: 'member' })
    },

    addComment: async (postId, content, me) => {
      signedIn(me)
      await call('POST', `/posts/${postId}/comments`, { as: 'member', body: { content: content.trim() } })
    },
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
