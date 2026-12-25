import { TEAMS_ERRORS } from '@/content/teams'
import { TeamsError, type TeamsRepository } from './repository'
import { TEAM_PARTS, type Attachment, type ListPage, type ListQuery, type PostInput, type TeamPartId, type TeamPost, type TeamsCategory, type Viewer } from './types'

/**
 * 실제 서버의 팀원 찾기 게시판 (docs/api/openapi.yaml API-BRD-001~005 · 007~010, board 는 늘 TEAMS). VITE_TEAMS=live 일 때 쓴다.
 * 주소: {baseUrl}/v1/posts ... (baseUrl 기본 '/api'). 글 하나 읽기와 쓰기에는 로그인한 회원의 access token 을 Authorization: Bearer 로 붙인다.
 * 쪽 번호는 화면은 1부터, API 는 0부터 센다. 분류 · 파트 · 모집 상태는 화면 글자와 API 값을 여기서 바꾼다.
 *
 * 첨부파일(API-BRD-009 · 010)은 files 를 켰을 때만 새로 올린다 (끄면 글쓰기에 첨부 칸이 보이지 않는다). 이미 붙은 파일은 늘 보인다.
 * 작성자 기수, 목록의 첨부 표시, 이전 · 다음 글은 API 가 주지 않는다.
 */
export interface TeamsHttpOptions {
  baseUrl?: string
  fetcher?: typeof fetch
  /** 부를 때마다 읽는다 (로그인 전이면 null) */
  getAccessToken: () => string | null
  /** 첨부파일을 올릴 수 있는지 (VITE_BOARD_FILES=live). 기본 false */
  files?: boolean
}

const CATEGORY_CODE = { 프로젝트: 'PROJECT', 스터디: 'STUDY', 소모임: 'GROUP', 공모전: 'CONTEST', 기타: 'ETC' } as const satisfies Record<TeamsCategory, string>
const categoryOf = (code: string): TeamsCategory => (Object.keys(CATEGORY_CODE) as TeamsCategory[]).find((c) => CATEGORY_CODE[c] === code) ?? '기타'
const PART_CODE = { frontend: 'FRONTEND', backend: 'BACKEND', ai: 'AI', design: 'DESIGN' } as const satisfies Record<TeamPartId, string>
const partsOf = (codes: readonly string[]): TeamPartId[] => TEAM_PARTS.map((p) => p.id).filter((id) => codes.includes(PART_CODE[id]))
const SORT_CODE = { deadline: 'DEADLINE', views: 'VIEWS' } as const satisfies Record<NonNullable<ListQuery['sort']>, string>

interface ApiPost {
  postId: string
  category: string
  title: string
  content: string
  authorName: string
  recruitStatus: 'RECRUITING' | 'CLOSED'
  startDate: string
  endDate: string
  parts: string[]
  headcount: number | null
  createdAt: string
  viewCount: number
  commentCount: number
  isEdited: boolean
}
interface ApiPage {
  totalElements: number
  totalPages: number
}
type ApiList = ApiPage & { content: ApiPost[]; counts: { total: number; recruiting: number } }
type ApiDetail = ApiPost & { board: 'TEAMS' | 'COMMUNITY'; isMine: boolean; contactUrl: string | null; attachments: ApiFile[] }
type ApiComments = ApiPage & { comments: { commentId: string; content: string; authorName: string; isPostAuthor: boolean; createdAt: string }[] }
interface ApiFile {
  fileId: string
  fileName: string
  size: number
}

/** 서버의 오류 코드 → 화면에 보일 오류. 여기 없는 것(서버 오류 · 연결 끊김)은 화면이 하던 일에 맞는 문장을 쓴다 (errorText 의 fallback) */
const KNOWN: Record<string, () => TeamsError> = {
  AUTH_REQUIRED: () => new TeamsError('UNAUTHORIZED', TEAMS_ERRORS.signedOut),
  NOT_AUTHOR: () => new TeamsError('NOT_AUTHOR', TEAMS_ERRORS.notAuthor),
  NOT_FOUND: () => new TeamsError('NOT_FOUND', TEAMS_ERRORS.notFound),
  POST_DELETED: () => new TeamsError('DELETED', TEAMS_ERRORS.deleted),
  VALIDATION_FAILED: () => new TeamsError('INVALID', TEAMS_ERRORS.invalid),
  RECRUIT_PERIOD_ENDED: () => new TeamsError('INVALID', TEAMS_ERRORS.reopen, { fields: { endDate: TEAMS_ERRORS.reopen } }),
  INVALID_ATTACHMENT: () => new TeamsError('INVALID', TEAMS_ERRORS.reattach, { fields: { attachmentIds: TEAMS_ERRORS.reattach } }),
  INVALID_FILE: () => new TeamsError('INVALID', TEAMS_ERRORS.fileRejected),
  FILE_NOT_FOUND: () => new TeamsError('NOT_FOUND', TEAMS_ERRORS.fileGone),
}

export function createHttpTeamsRepository({ baseUrl = '/api', fetcher = (...args) => fetch(...args), getAccessToken, files = false }: TeamsHttpOptions): TeamsRepository {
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
    const code = isObject(json) && typeof json.code === 'string' ? json.code : res.status === 401 ? 'AUTH_REQUIRED' : ''
    throw (Object.hasOwn(KNOWN, code) ? KNOWN[code]() : new Error(`게시판 API ${method} ${path}: ${res.status} ${code}`))
  }

  /** 로그인 확인. 끝났으면 서버에 묻지 않는다 */
  const signedIn = (me: Viewer | null) => {
    if (!me) throw KNOWN.AUTH_REQUIRED()
  }

  const toPost = (p: ApiPost): TeamPost => ({
    id: p.postId,
    category: categoryOf(p.category),
    title: p.title,
    content: p.content,
    author: { name: p.authorName, generation: null },
    createdAt: p.createdAt,
    edited: p.isEdited,
    views: p.viewCount,
    startDate: p.startDate,
    endDate: p.endDate,
    status: p.recruitStatus === 'CLOSED' ? '마감' : '모집중',
    parts: partsOf(p.parts),
    headcount: p.headcount,
    contactUrl: null,
    attachments: [],
    commentCount: p.commentCount,
    isMine: false,
  })
  const toFile = (f: ApiFile): Attachment => ({ id: f.fileId, name: f.fileName, size: f.size })

  const list = async (q: ListQuery): Promise<ListPage> => {
    const p = new URLSearchParams({ board: 'TEAMS', page: String(q.page - 1) })
    if (q.category) p.set('category', CATEGORY_CODE[q.category])
    if (q.status) p.set('recruitStatus', q.status === '마감' ? 'CLOSED' : 'RECRUITING')
    if (q.part) p.set('part', PART_CODE[q.part])
    if (q.sort) p.set('sort', SORT_CODE[q.sort])
    if (q.q) p.set('keyword', q.q)
    const r = await call<ApiList>('GET', `/posts?${p}`)
    const pageCount = Math.max(1, r.totalPages)
    // 없는 쪽(?page=99, 글이 지워져 줄어든 끝 쪽)이면 마지막 쪽을 준다
    if (q.page > pageCount) return list({ ...q, page: pageCount })
    return { items: r.content.map(toPost), total: r.totalElements, page: q.page, pageCount, counts: { total: r.counts.total, open: r.counts.recruiting } }
  }

  /** 글쓰기 · 수정이 함께 보내는 칸 */
  const bodyOf = (x: PostInput) => ({
    category: CATEGORY_CODE[x.category],
    title: x.title.trim(),
    content: x.content.trim(),
    startDate: x.startDate,
    endDate: x.endDate,
    parts: x.parts.map((p) => PART_CODE[p]),
    headcount: x.headcount,
    contactUrl: x.contactUrl,
    attachmentIds: x.attachmentIds,
  })

  return {
    can: { files },

    list,

    adjacent: async () => ({ prev: null, next: null }),

    get: async (id) => {
      const p = await call<ApiDetail>('GET', `/posts/${seg(id)}`, { as: 'member' })
      // 소식 게시판의 글은 여기서는 없는 글이다
      if (p.board !== 'TEAMS') throw KNOWN.NOT_FOUND()
      return { ...toPost(p), contactUrl: p.contactUrl, attachments: p.attachments.map(toFile), isMine: p.isMine }
    },

    /** 100개씩 준다. 댓글이 그보다 많은 글은 드물어 끝까지 이어서 받는다 */
    comments: async (postId) => {
      const all: ApiComments['comments'] = []
      for (let page = 0, pages = 1; page < pages; page++) {
        const r = await call<ApiComments>('GET', `/posts/${seg(postId)}/comments?page=${page}`)
        all.push(...r.comments)
        pages = r.totalPages
      }
      return all.map((c) => ({ id: c.commentId, postId, author: { name: c.authorName, generation: null }, byOwner: c.isPostAuthor, content: c.content, createdAt: c.createdAt }))
    },

    fileUrl: async (file) => (await call<{ downloadUrl: string }>('GET', `/files/${seg(file.id)}/download`)).downloadUrl,

    upload: async (file, me) => {
      signedIn(me)
      const body = new FormData()
      body.append('file', file)
      return toFile(await call<ApiFile>('POST', '/files', { as: 'member', body }))
    },

    create: async (input, me) => {
      signedIn(me)
      const r = await call<{ postId: string }>('POST', '/posts', { as: 'member', body: { board: 'TEAMS', ...bodyOf(input) } })
      return { id: r.postId }
    },

    update: async (id, input, me) => {
      signedIn(me)
      await call('PUT', `/posts/${seg(id)}`, { as: 'member', body: { ...bodyOf(input), recruitStatus: input.status === '마감' ? 'CLOSED' : 'RECRUITING' } })
      return { id }
    },

    remove: async (id, me) => {
      signedIn(me)
      await call('DELETE', `/posts/${seg(id)}`, { as: 'member' })
    },

    addComment: async (postId, content, me) => {
      signedIn(me)
      await call('POST', `/posts/${seg(postId)}/comments`, { as: 'member', body: { content: content.trim() } })
    },
  }
}

/** 주소에 끼워 넣는 id */
const seg = (id: string) => encodeURIComponent(id)
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
