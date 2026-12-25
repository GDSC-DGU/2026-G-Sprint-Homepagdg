import { TEAM_PARTS, type TeamPartId } from '@/features/teams/data/types'
import { COMMON_ERRORS, createAdminCall, inOurWords, seg, type AdminHttpOptions, type KnownErrors } from '../common/http'
import type { Page, PageQuery } from '../common/types'
import type { BoardsRepository } from './repository'
import { COMMUNITY_CATEGORY_CODE, MEMBER_POST, POST_NOT_FOUND, type BoardId, type CommentRow, type CommunityPostInput, type PostCategory, type PostRow, type TeamsCategory } from './types'

/**
 * 게시판 관리 저장소의 실제 서버 구현 (VITE_ADMIN_BOARDS=live). 명세: docs/api/openapi.yaml BRD-011~017.
 * 부르는 방법(주소 · 로그인 · 실패 알리기)은 common/http.ts. 쪽 번호는 화면은 1부터, API 는 0부터 센다.
 * 서버는 한 번에 100개까지만 주고 지운다: '전부 선택'처럼 더 많으면 여기서 나눠 부른다.
 */
export interface HttpBoardsOptions extends AdminHttpOptions {
  /** 저장 · 삭제가 성공한 뒤 (화면이 목록을 다시 받게) */
  onChange?: () => void
}

const MAX_AT_ONCE = 100
const DEFAULT_SIZE = 10

interface PageDto<T> {
  content: T[]
  page: number
  totalElements: number
  totalPages: number
}
interface PostDto {
  postId: string
  board: 'TEAMS' | 'COMMUNITY'
  category: string
  title: string
  content: string
  authorName: string
  isAdminPost: boolean
  recruitStatus: 'RECRUITING' | 'CLOSED' | null
  startDate: string | null
  endDate: string | null
  parts: string[]
  headcount: number | null
  viewCount: number
  commentCount: number
  createdAt: string
  createdBy: string | null
  updatedAt: string | null
  updatedBy: string | null
  attachments: { fileId: string; fileName: string; size: number }[]
}
interface CommentDto {
  commentId: string
  postId: string
  postTitle: string
  content: string
  authorName: string
  createdAt: string
}

const BOARD_CODE = { teams: 'TEAMS', community: 'COMMUNITY' } as const satisfies Record<BoardId, string>
const TEAMS_CATEGORY_CODE = { 프로젝트: 'PROJECT', 스터디: 'STUDY', 소모임: 'GROUP', 공모전: 'CONTEST', 기타: 'ETC' } as const satisfies Record<TeamsCategory, string>
const CATEGORY_CODE: Record<BoardId, Record<string, string>> = { teams: TEAMS_CATEGORY_CODE, community: COMMUNITY_CATEGORY_CODE }
const categoryOf = (board: BoardId, code: string) => (Object.entries(CATEGORY_CODE[board]).find(([, c]) => c === code)?.[0] ?? '기타') as PostCategory
const PART_CODE = { frontend: 'FRONTEND', backend: 'BACKEND', ai: 'AI', design: 'DESIGN' } as const satisfies Record<TeamPartId, string>

const KNOWN: KnownErrors = {
  ...COMMON_ERRORS,
  VALIDATION_FAILED: { message: '입력한 내용을 확인해 주세요.' },
  NOT_FOUND: { message: POST_NOT_FOUND },
  POST_DELETED: { message: POST_NOT_FOUND },
  MEMBER_POST: { message: MEMBER_POST },
  INVALID_ATTACHMENT: { message: '올린 첨부파일을 찾을 수 없습니다. 다시 올려 주세요.', field: 'attachments' },
  PERIOD_REQUIRED: { message: '시작일과 종료일을 선택해 주세요.', field: 'startDate' },
}

const toPost = (p: PostDto): PostRow => {
  const board: BoardId = p.board === 'TEAMS' ? 'teams' : 'community'
  return {
    id: p.postId,
    board,
    category: categoryOf(board, p.category),
    title: p.title,
    content: p.content,
    authorName: p.authorName,
    byAdmin: p.isAdminPost,
    createdAt: p.createdAt,
    views: p.viewCount,
    startDate: p.startDate,
    endDate: p.endDate,
    recruitStatus: p.recruitStatus && (p.recruitStatus === 'CLOSED' ? '마감' : '모집중'),
    parts: TEAM_PARTS.map((x) => x.id).filter((id) => p.parts.includes(PART_CODE[id])),
    headcount: p.headcount,
    // 주소와 형식은 주지 않는다. 내려받을 주소는 누를 때 묻는다 (common/httpUploads.ts)
    attachments: p.attachments.map((f) => ({ fileId: f.fileId, url: '', name: f.fileName, type: '', size: f.size })),
    commentCount: p.commentCount,
    posted: p.createdBy === null ? null : { name: p.createdBy, at: p.createdAt },
    edited: p.updatedBy === null || p.updatedAt === null ? null : { name: p.updatedBy, at: p.updatedAt },
  }
}

const bodyOf = (x: CommunityPostInput) => ({ ...x, category: COMMUNITY_CATEGORY_CODE[x.category], title: x.title.trim(), content: x.content.trim() })

export function createHttpBoardsRepository({ onChange, ...options }: HttpBoardsOptions): BoardsRepository {
  const call = inOurWords(createAdminCall(options), KNOWN)
  const change = async <T>(run: Promise<T>): Promise<T> => {
    const v = await run
    onChange?.()
    return v
  }

  const paged = async <D, T>(path: string, params: Record<string, string | undefined>, { page = 1, pageSize = DEFAULT_SIZE }: PageQuery, toItem: (d: D) => T): Promise<Page<T>> => {
    const at = (n: number, size: number) => {
      const q = new URLSearchParams()
      for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
      q.set('page', String(n - 1))
      q.set('size', String(size))
      return call<PageDto<D>>('GET', `${path}?${q}`)
    }
    if (pageSize > MAX_AT_ONCE) {
      // 처음부터 pageSize 개 (전부 선택)
      const items: D[] = []
      let total = 0
      for (let n = 1, pages = 1; n <= pages && items.length < pageSize; n++) {
        const d = await at(n, MAX_AT_ONCE)
        items.push(...d.content)
        ;[pages, total] = [d.totalPages, d.totalElements]
      }
      return { items: items.slice(0, pageSize).map(toItem), total, page: 1, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
    }
    let d = await at(page, pageSize)
    // 줄어든 목록의 뒤쪽을 열면(빈 쪽) 마지막 쪽을 다시 받는다
    if (page > d.totalPages && d.totalElements > 0) d = await at(d.totalPages, pageSize)
    return { items: d.content.map(toItem), total: d.totalElements, page: d.totalElements > 0 ? d.page + 1 : 1, pageSize, totalPages: Math.max(1, d.totalPages) }
  }

  /** 100개씩 나눠 지운다. 도중에 실패해도 그때까지 지운 것이 목록에 반영되게 한다 */
  const removeAll = async (path: string, key: 'postIds' | 'commentIds', ids: string[]) => {
    let deletedCount = 0
    try {
      for (let i = 0; i < ids.length; i += MAX_AT_ONCE) deletedCount += (await call<{ deletedCount: number }>('DELETE', path, { [key]: ids.slice(i, i + MAX_AT_ONCE) })).deletedCount
    } finally {
      if (deletedCount > 0) onChange?.()
    }
    return { deletedCount }
  }

  return {
    listPosts: (board, { category, keyword, ...page }) => paged<PostDto, PostRow>('/posts', { board: BOARD_CODE[board], category: category && CATEGORY_CODE[board][category], keyword: keyword?.trim() }, page, toPost),
    listComments: (board, { keyword, ...page }) =>
      paged<CommentDto, CommentRow>('/comments', { board: BOARD_CODE[board], keyword: keyword?.trim() }, page, (c) => ({ id: c.commentId, board, postId: c.postId, postTitle: c.postTitle, authorName: c.authorName, content: c.content, createdAt: c.createdAt })),
    deletePosts: (ids) => removeAll('/posts', 'postIds', ids),
    deleteComments: (ids) => removeAll('/comments', 'commentIds', ids),
    getPost: async (postId) => toPost(await call<PostDto>('GET', `/posts/${seg(postId)}`)),
    createPost: (input) => change(call<{ postId: string }>('POST', '/posts', bodyOf(input))),
    updatePost: (postId, input) => change(call<{ postId: string }>('PUT', `/posts/${seg(postId)}`, bodyOf(input))),
  }
}
