import type { TeamPartId } from '@/features/teams/data/types'
import type { AuditStamp, FileRef, IsoTime, Page, PageQuery, Ymd } from '../common/types'

/**
 * 게시판 관리 (P-ABD-01 · 02 · 03, F-BRD-009 · 010, API-BRD-011~017).
 * 저장소 메서드는 명세 API 와 한 줄씩 맞는다 (data/boards/repository.ts). 분류는 화면 글자(공지 · 세션 …)로 두고,
 * http 구현이 API 값(NOTICE · SESSION …)으로 바꾼다 (COMMUNITY_CATEGORY_CODE).
 * 주인: 게시판 · 프로젝트 · 콘텐츠 담당 (2단계). 대시보드가 posts · comments 를 읽으므로
 * AdminPost 의 id · board · category · title · authorName · createdAt · deleted, AdminComment 의 id · board · postId · authorName · content · createdAt · deleted 는 이름을 유지해 주세요.
 */
export type BoardId = 'teams' | 'community'

/** Teams 분류 (F-TEM-002) */
export const TEAMS_CATEGORIES = ['프로젝트', '스터디', '소모임', '공모전', '기타'] as const
/** Community 분류. 공지 · 세션 · 행사는 관리자 게시글 (F-BRD-010) */
export const COMMUNITY_CATEGORIES = ['공지', '세션', '행사', '정보 공유', '기타'] as const
/** Community 분류의 API 값 (API-BRD-015 · 017 category) */
export const COMMUNITY_CATEGORY_CODE = { 공지: 'NOTICE', 세션: 'SESSION', 행사: 'EVENT', '정보 공유': 'INFO', 기타: 'ETC' } as const satisfies Record<(typeof COMMUNITY_CATEGORIES)[number], string>
export type TeamsCategory = (typeof TEAMS_CATEGORIES)[number]
export type CommunityCategory = (typeof COMMUNITY_CATEGORIES)[number]
export type PostCategory = TeamsCategory | CommunityCategory

export const BOARD_LABEL: Record<BoardId, string> = { teams: '팀원 찾기', community: '소식' }

export interface AdminPost {
  id: string
  board: BoardId
  /** 목록 번호 (게시판마다 1부터) */
  no: number
  category: PostCategory
  title: string
  /** 일반 텍스트 (명세 v1.2) */
  content: string
  /** 작성자 표시 이름. 관리자 게시글은 '운영진' */
  authorName: string
  /** 작성자 기수 (Teams 글: 학번으로 확인된 사용자의 기수). 관리자 게시글은 없음 */
  authorGeneration?: number | null
  /** 관리자 게시글(API isAdminPost, F-BRD-010): 목록에서 음영 + [수정] */
  byAdmin: boolean
  createdAt: IsoTime
  views: number
  /** Teams 모집 기간 · Community 세션 · 행사 기간 */
  startDate: Ymd | null
  endDate: Ymd | null
  /** Teams 모집 상태 (종료일 · 작성자 마감으로 정한다: teams/data/rules.ts statusOf) */
  recruitStatus: '모집중' | '마감' | null
  /** Teams: 작성자가 종료일 전에 직접 마감했는지 */
  closedByAuthor?: boolean
  /** Teams: 구하는 파트 (비면 파트 무관) */
  parts?: TeamPartId[]
  /** Teams: 모집 인원 (정하지 않았으면 null) */
  headcount?: number | null
  attachments: FileRef[]
  /** 게시한 관리자 계정 (관리자 게시글의 내부 기록, 화면에는 '운영진') */
  posted: AuditStamp | null
  /** 마지막으로 수정한 관리자 계정 · 시각 (관리자 게시글만, API-BRD-017). 있으면 '수정됨' */
  edited: AuditStamp | null
  /** 삭제 상태 (실제로 지우지 않음, 복구 없음, F-BRD-004). 삭제한 계정 · 시각 */
  deleted: AuditStamp | null
}

export interface AdminComment {
  id: string
  board: BoardId
  postId: string
  authorName: string
  /** 작성자 기수 (Teams 댓글) */
  authorGeneration?: number | null
  content: string
  createdAt: IsoTime
  deleted: AuditStamp | null
}

/** store 의 boards 칸 */
export interface BoardsState {
  posts: AdminPost[]
  comments: AdminComment[]
}

/**
 * 목록 한 줄 (API-BRD-011 응답 postId · category · title · authorName · isAdminPost(byAdmin) · viewCount(views) · commentCount · createdAt
 * + 화면의 내용 보기 · Teams 모집 열이 쓰는 값. http 로 붙일 때 내용 보기는 공개 글 조회(API-BRD-002)로 채운다)
 */
export interface PostRow extends AdminPost {
  commentCount: number
}

/** 기간이 필수이고 홈 캘린더 · 대시보드 행사 일정에 나오는 분류 (F-BRD-010 1) */
export const PERIOD_CATEGORIES: readonly CommunityCategory[] = ['세션', '행사']
/** 공개 Community 목록 위에 고정되는 분류 (API-BRD-001 pinned. 관리자 목록은 고정하지 않고 최신순) */
export const PINNED_CATEGORY: CommunityCategory = '공지'
/** 게시글당 첨부파일 수 (API-BRD-015 · 017 attachmentIds maxItems 2) */
export const ATTACHMENT_MAX = 2
/**
 * 제목 · 내용 길이 (글자 수, 공개 글쓰기 teams/data/rules.ts 와 같다).
 * API-BRD-015 · 017 은 UTF-8 바이트로 센다(제목 300 · 내용 3000). 한 글자는 길어야 3byte 라 이 글자 수를 지키면 바이트 제한도 늘 지킨다.
 */
export { CONTENT_MAX, TITLE_MAX } from '@/features/teams/data/rules'

/** 댓글 목록 한 줄 (API-BRD-012 응답 commentId · postId · postTitle · authorName · createdAt + 내용) */
export interface CommentRow extends AdminComment {
  postTitle: string
}

/** API-BRD-011 쿼리 */
export interface PostListQuery extends PageQuery {
  /** '전체' 면 비움 */
  category?: PostCategory
  /** 제목 · 내용 · 작성자 */
  keyword?: string
}

/** API-BRD-012 쿼리 */
export interface CommentListQuery extends PageQuery {
  /** 내용 · 작성자 */
  keyword?: string
}

/** API-BRD-015 · 017 요청 (board 는 늘 Community 라 보내지 않는다) */
export interface CommunityPostInput {
  category: CommunityCategory
  title: string
  startDate: Ymd | null
  endDate: Ymd | null
  content: string
  attachmentIds: string[]
}

/**
 * API-BRD-016 응답 (관리자 글 수정 화면용, 조회수는 올리지 않는다) + content.
 * 명세 응답에 content 가 빠져 있다: 수정 화면에 내용을 채우려면 필요해 백엔드에 더해 달라고 한다.
 */
export interface AdminPostDetail {
  id: string
  category: CommunityCategory
  title: string
  content: string
  startDate: Ymd | null
  endDate: Ymd | null
  attachments: FileRef[]
  posted: AuditStamp | null
  edited: AuditStamp | null
}

export type PostPage = Page<PostRow>
export type CommentPage = Page<CommentRow>
