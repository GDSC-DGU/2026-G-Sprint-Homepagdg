import type { Adjacent, Attachment, BoardSummary, ListPage, ListQuery, PostInput, PostUpdate, TeamComment, TeamPost, Viewer } from './types'
import type { FieldErrors } from './rules'

/** 저장소가 할 수 있는 것. 화면은 못 하는 것을 숨긴다 (받아 주지 않을 칸을 채우게 하지 않는다) */
export interface TeamsCan {
  /** 모집 파트 · 모집 인원 · 연락 링크 (파트로 거르기도) */
  terms: boolean
  /** 정렬(마감 임박순 · 조회순)과 목록 위 '마감 임박' */
  sorts: boolean
}

/**
 * 팀원 찾기 게시판의 '창구'. 화면은 이 인터페이스만 쓴다.
 * 구현은 둘이다: 예시(sampleRepository.ts: 브라우저 메모리, 새로고침하면 처음으로)와 실제 서버(httpRepository.ts, VITE_TEAMS=live).
 * 어느 것을 쓸지는 teamsRepo.ts 가 정한다.
 *
 * 쓰기(글 · 댓글 · 첨부 · 수정 · 삭제)는 로그인한 회원만 (F-BRD-003 · F-AUTH-002). 학번 · PIN 은 없다.
 * me: 지금 로그인한 회원 (없으면 null → UNAUTHORIZED). http 구현은 me 대신 로그인 토큰을 보낸다.
 */
export interface TeamsRepository {
  readonly can: TeamsCan
  /** 목록 (최신순, 한 쪽 10개). 분류 · 모집 상태 · 파트 · 검색어(제목 · 내용 · 작성자)를 함께 적용 */
  list(query: ListQuery): Promise<ListPage>
  /** 목록 위 숫자: 전체 글 · 모집 중인 글 */
  summary(): Promise<BoardSummary>
  /** 이 글의 이전 글(더 오래된) · 다음 글(더 새로운). 모르면 null (화면에서 빠진다) */
  adjacent(id: string): Promise<Adjacent>
  /** 글 하나 (API-BRD-002). 삭제된 글은 DELETED, 없는 글은 NOT_FOUND. me 가 작성자면 isMine */
  get(id: string, me: Viewer | null): Promise<TeamPost>
  /** 들어올 때마다 조회수 +1. 바뀐 조회수를 돌려준다. 서버는 글을 줄 때(get) 스스로 세므로 http 구현에는 없다 */
  countView?(id: string): Promise<number>
  /** 댓글 (작성 순서) */
  comments(postId: string): Promise<TeamComment[]>
  /** 첨부파일을 내려받을 주소 (API-BRD-010). 서버 주소는 5분만 쓸 수 있어 누를 때마다 받는다 */
  fileUrl(file: Attachment): Promise<string>
  /** 첨부파일 올리기 (API-BRD-009). 등록 전에는 목록에서 빼기만 하면 된다 */
  upload(file: File, me: Viewer | null): Promise<Attachment>
  /** 글쓰기 (API-BRD-003). 작성자는 로그인한 사람 */
  create(input: PostInput, me: Viewer | null): Promise<{ id: string }>
  /** 수정 (API-BRD-004). 작성자가 아니면 NOT_AUTHOR */
  update(id: string, input: PostUpdate, me: Viewer | null): Promise<{ id: string }>
  /** 삭제 (API-BRD-005): 실제로 지우지 않고 삭제 상태로 (댓글도 함께 숨김). 작성자가 아니면 NOT_AUTHOR */
  remove(id: string, me: Viewer | null): Promise<void>
  /** 댓글 (API-BRD-008). 고치기 · 지우기는 없다 (부적절한 댓글은 운영진이 지운다) */
  addComment(postId: string, content: string, me: Viewer | null): Promise<void>
}

export type TeamsErrorCode =
  /** 입력 칸 오류 (fields) */
  | 'INVALID'
  /** 로그인 전 · 로그인 시간이 끝남 (서버 401) */
  | 'UNAUTHORIZED'
  /** 작성자가 아님 (서버 403) */
  | 'NOT_AUTHOR'
  | 'NOT_FOUND'
  | 'DELETED'

export class TeamsError extends Error {
  readonly code: TeamsErrorCode
  readonly fields?: FieldErrors
  constructor(code: TeamsErrorCode, message: string, extra: { fields?: FieldErrors } = {}) {
    super(message)
    this.name = 'TeamsError'
    this.code = code
    this.fields = extra.fields
  }
}

/** 화면에 보일 오류 문장: 서버가 이유를 알려 주면 그것을, 모르면 하던 일에 맞는 fallback 을 쓴다 */
export function errorText(e: unknown, fallback: string): string {
  return e instanceof TeamsError ? e.message : fallback
}
