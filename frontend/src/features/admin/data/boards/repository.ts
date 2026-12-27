import type { BoardId, CommentListQuery, CommentPage, CommunityPostInput, PostListQuery, PostPage, PostRow } from './types'

/**
 * 게시판 관리 저장소. 메서드 하나가 명세서 API 하나다 (docs/api/openapi.yaml API-BRD-011~017).
 * 구현은 둘이다: 예시(mockRepository.ts)와 실제 서버(httpRepository.ts, VITE_ADMIN_BOARDS=live).
 * 페이지는 화면처럼 1부터 센다 (API 는 0부터: http 구현이 1을 뺀다). 페이지당 10개.
 * 주인: 2단계 게시판 담당. 메서드를 더하거나 바꿔도 되지만 이름 · 모양을 바꾸면 mockRepository.ts 도 같이 고친다.
 */
export interface BoardsRepository {
  /**
   * API-BRD-011 GET /api/v1/admin/posts?board&category&keyword&page — 최신순, 삭제 상태 제외.
   * 검색: 제목 + 내용 + 작성자 이름 (관리자 글은 '운영진'으로만 찾힌다). 공지 고정은 공개 목록에서만 (관리자 목록은 최신순)
   */
  listPosts(board: BoardId, query: PostListQuery): Promise<PostPage>
  /** API-BRD-013 DELETE /api/v1/admin/posts { postIds[] } — 삭제 상태(누가 · 언제)로 바꾸고 달린 댓글도 숨김. 없거나 이미 지운 id 는 건너뛴다 */
  deletePosts(postIds: string[]): Promise<{ deletedCount: number }>
  /** API-BRD-012 GET /api/v1/admin/comments?board&keyword&page — 최신순, 삭제 상태 · 지운 글의 댓글 제외. 검색: 내용 + 작성자 */
  listComments(board: BoardId, query: CommentListQuery): Promise<CommentPage>
  /** API-BRD-014 DELETE /api/v1/admin/comments { commentIds[] } */
  deleteComments(commentIds: string[]): Promise<{ deletedCount: number }>
  /** API-BRD-015 POST /api/v1/admin/posts — Community 에 '운영진' 이름으로 게시 */
  createPost(input: CommunityPostInput): Promise<{ postId: string }>
  /** API-BRD-016 GET /api/v1/admin/posts/{postId} — 글 하나: 소식 수정 화면과 댓글의 원문 보기. 회원 글도 읽는다 (없거나 지운 글은 NOT_FOUND) */
  getPost(postId: string): Promise<PostRow>
  /** API-BRD-017 PUT /api/v1/admin/posts/{postId} — 관리자 글 수정 (회원 글은 FORBIDDEN. '수정됨', 수정한 계정 · 시각 기록). 첨부는 최종 목록 전체 */
  updatePost(postId: string, input: CommunityPostInput): Promise<{ postId: string }>
}
