import type { Adjacent, Attachment, BoardSummary, ListPage, ListQuery, PostInput, PostUpdate, TeamComment, TeamPost, Viewer } from './types'
import type { FieldErrors } from './rules'

/**
 * 팀원 찾기 게시판의 '창구'. 화면은 이 인터페이스만 쓴다.
 * 지금은 예시 구현(sampleRepository.ts: 브라우저 메모리, 새로고침하면 처음으로)이고,
 * 백엔드 API 가 생기면 같은 모양의 http 구현을 만들어 teamsRepo.ts 에서 바꿔 끼운다. 화면 코드는 그대로다.
 *
 * 쓰기(글 · 댓글 · 첨부 · 수정 · 삭제)는 로그인한 회원만 (F-BRD-003 · F-AUTH-002). 학번 · PIN 은 없다.
 * me: 지금 로그인한 회원 (없으면 null → UNAUTHORIZED). http 구현은 me 대신 로그인 토큰을 보낸다.
 */
export interface TeamsRepository {
  /** 목록 (최신순, 한 쪽 10개). 분류 · 모집 상태 · 파트 · 검색어(제목 · 내용 · 작성자)를 함께 적용 */
  list(query: ListQuery): Promise<ListPage>
  /** 머리 안내판 숫자 + 옆 칸 (마감 임박 · 많이 본 글) */
  summary(): Promise<BoardSummary>
  /** 이 글의 이전 글(더 오래된) · 다음 글(더 새로운) */
  adjacent(id: string): Promise<Adjacent>
  /** 글 하나 (API-BRD-002). 삭제된 글은 DELETED, 없는 글은 NOT_FOUND. me 가 작성자면 isMine */
  get(id: string, me: Viewer | null): Promise<TeamPost>
  /** 들어올 때마다 조회수 +1. 바뀐 조회수를 돌려준다 */
  countView(id: string): Promise<number>
  /** 댓글 (작성 순서) */
  comments(postId: string): Promise<TeamComment[]>
  /** 첨부파일 올리기 (API-BRD-009). 등록 전에는 목록에서 빼기만 하면 된다 */
  upload(file: File, me: Viewer | null): Promise<Attachment>
  /** 글쓰기 (API-BRD-003). 작성자는 로그인한 사람 */
  create(input: PostInput, me: Viewer | null): Promise<TeamPost>
  /** 수정 (API-BRD-004). 작성자가 아니면 NOT_AUTHOR */
  update(id: string, input: PostUpdate, me: Viewer | null): Promise<TeamPost>
  /** 삭제 (API-BRD-005): 실제로 지우지 않고 삭제 상태로 (댓글도 함께 숨김). 작성자가 아니면 NOT_AUTHOR */
  remove(id: string, me: Viewer | null): Promise<void>
  /** 댓글 (API-BRD-008). 고치기 · 지우기는 없다 (부적절한 댓글은 운영진이 지운다) */
  addComment(postId: string, content: string, me: Viewer | null): Promise<TeamComment>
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

/** 명세 안내 문구 (F-AUTH-002 예외 1, API 401) */
export const NOT_AUTHOR_MESSAGE = '작성자만 수정 · 삭제할 수 있어요.'
export const LOGIN_REQUIRED_MESSAGE = '로그인이 필요합니다.'

export function errorText(e: unknown): string {
  if (e instanceof TeamsError) return e.message
  return '잠시 문제가 생겼습니다. 다시 시도해 주세요.'
}
