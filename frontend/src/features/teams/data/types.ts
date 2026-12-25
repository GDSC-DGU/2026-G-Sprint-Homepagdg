/**
 * 팀원 찾기 게시판 (명세 P-TEM-001 · 002 · 003, P-COM-03).
 * 명세에 없는 칸: 구하는 파트 · 모집 인원 · 연락 방법 링크 (4기 Organizer 결정 2026-11, 백엔드 명세에 추가 요청 필요).
 */

/** 분류 (F-TEM-002) */
export const TEAMS_CATEGORIES = ['프로젝트', '스터디', '소모임', '공모전', '기타'] as const
export type TeamsCategory = (typeof TEAMS_CATEGORIES)[number]

/** 모집 상태: 마감일 다음 날 0시(KST)에 자동으로 마감, 작성자가 바로 마감할 수도 있다 */
export const RECRUIT_STATUSES = ['모집중', '마감'] as const
export type RecruitStatus = (typeof RECRUIT_STATUSES)[number]

/**
 * 모집 파트 (4기 네 파트). 순서는 지원하기 · 지원서와 같다. 화면에 쓰는 이름(short)도 사이트 다른 곳과 같은 전체 이름
 * ('PD · FE · BE' 줄임말은 프로듀서 등으로 읽혀서 뺐다: 4기 Organizer 2026-11-05)
 */
export const TEAM_PARTS = [
  { id: 'frontend', short: 'Frontend', name: 'Frontend' },
  { id: 'backend', short: 'Backend', name: 'Backend' },
  { id: 'ai', short: 'AI/ML', name: 'AI/ML' },
  { id: 'design', short: 'Product Design', name: 'Product Design' },
] as const
export type TeamPartId = (typeof TEAM_PARTS)[number]['id']

/** 'YYYY-MM-DD' (한국 날짜) */
export type Ymd = string

/** 글 · 댓글 작성자: 로그인한 회원의 이름 + 기수 (기수를 모르면 null, 이름만 보인다) */
export interface Author {
  name: string
  generation: number | null
}

export interface Attachment {
  id: string
  name: string
  size: number
}

export interface TeamPost {
  id: string
  category: TeamsCategory
  title: string
  /** 일반 텍스트. 목록 API 는 본문을 주지 않아 빈 글자일 수 있다 */
  content: string
  author: Author
  createdAt: string
  /** 고친 적이 있으면 '수정됨' */
  edited: boolean
  views: number
  startDate: Ymd
  endDate: Ymd
  status: RecruitStatus
  parts: TeamPartId[]
  /** 모집 인원. 정하지 않았으면 null */
  headcount: number | null
  /** 연락 방법 링크 (오픈채팅 · 디스코드 등) */
  contactUrl: string | null
  attachments: Attachment[]
  /** 댓글 수. 글 하나를 받는 API(API-BRD-002)는 알려 주지 않아 null 일 수 있다 (댓글 목록에서 센다) */
  commentCount: number | null
  /** 지금 로그인한 사람이 쓴 글인지 (API-BRD-002 isMine). true 일 때만 [수정] · [삭제]가 보인다 (F-AUTH-002). 목록에서는 늘 false */
  isMine: boolean
}

export interface TeamComment {
  id: string
  postId: string
  author: Author
  /** 글쓴이가 단 댓글 ('작성자' 표시). 서버가 알려 주지 않으면 false: 이름만 같은 다른 사람일 수 있다 */
  byOwner: boolean
  content: string
  createdAt: string
}

/** 정렬: 최신순 (기본, 명세) · 마감 임박순 (모집 중인 글을 마감일이 가까운 순으로 먼저) · 조회순 */
export const SORTS = [
  { id: 'latest', label: '최신순' },
  { id: 'deadline', label: '마감 임박순' },
  { id: 'views', label: '조회순' },
] as const
export type SortId = (typeof SORTS)[number]['id']

export interface ListQuery {
  category?: TeamsCategory
  status?: RecruitStatus
  part?: TeamPartId
  q?: string
  /** 비우면 최신순 */
  sort?: Exclude<SortId, 'latest'>
  page: number
}

export interface ListPage {
  items: TeamPost[]
  total: number
  page: number
  pageCount: number
}

/** 이전 · 다음 글에 쓰는 짧은 글 정보 */
export interface PostBrief {
  id: string
  category: TeamsCategory
  title: string
  status: RecruitStatus
  endDate: Ymd
  views: number
  commentCount: number
}

export interface BoardSummary {
  /** 지금 모집 중인 글 */
  open: number
  total: number
}

/** 글 보기 아래 이전 글(더 오래된) · 다음 글(더 새로운) */
export interface Adjacent {
  prev: PostBrief | null
  next: PostBrief | null
}

/**
 * 게시판에서 '나' (로그인한 회원, F-AUTH-001). 예시 저장소가 작성자 · isMine 을 정하려고 받는다.
 * 백엔드 저장소는 이 값 대신 로그인 토큰으로 서버가 사람을 안다 (null 이면 로그인 전 · 로그인 시간이 끝남).
 */
export interface Viewer {
  userId: string
  name: string
}

export interface PostInput {
  category: TeamsCategory
  title: string
  startDate: Ymd
  endDate: Ymd
  parts: TeamPartId[]
  headcount: number | null
  contactUrl: string | null
  content: string
  /** 올려 둔 첨부파일 (upload 결과의 id) */
  attachmentIds: string[]
}

/** 수정: 모집 상태도 바꿀 수 있다 */
export interface PostUpdate extends PostInput {
  status: RecruitStatus
}
