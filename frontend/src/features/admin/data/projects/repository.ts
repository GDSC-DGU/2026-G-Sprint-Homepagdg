import type { AdminProject, ProjectImage, ProjectInput, ProjectListQuery, ProjectPage } from './types'

/**
 * 프로젝트 관리 저장소 (메서드 하나 = 명세서 API 하나, docs/api/openapi.yaml API-PRJ-003~009).
 * 페이지는 화면처럼 1부터 센다 (API 는 0부터: http 구현이 1을 뺀다). 주인: 2단계 프로젝트 담당
 */
export interface ProjectsRepository {
  /** API-PRJ-003 GET /api/v1/admin/projects?keyword&visibility&page&size — 비공개 포함, 최신 등록순, 기본 20개. 검색: 제목 + 간단한 설명 */
  list(query: ProjectListQuery): Promise<ProjectPage>
  /** API-PRJ-004 GET /api/v1/admin/projects/{projectId} (수정 화면) — 비공개도 보인다, 없거나 지운 프로젝트는 NOT_FOUND */
  get(projectId: string): Promise<AdminProject>
  /** API-PRJ-005 POST /api/v1/admin/projects/images — 썸네일 · 추가 이미지 (JPG · PNG, 5MB 이하) */
  uploadImage(file: File): Promise<ProjectImage>
  /** API-PRJ-006 POST /api/v1/admin/projects */
  create(input: ProjectInput): Promise<{ projectId: string }>
  /** API-PRJ-007 PUT /api/v1/admin/projects/{projectId} — 수정한 계정 · 시각 기록 */
  update(projectId: string, input: ProjectInput): Promise<{ projectId: string }>
  /** API-PRJ-008 PATCH /api/v1/admin/projects/{projectId}/visibility — 목록의 공개 전환 */
  setVisibility(projectId: string, isPublic: boolean): Promise<{ projectId: string; isPublic: boolean }>
  /** API-PRJ-009 DELETE /api/v1/admin/projects/{projectId} — 삭제 상태로 (누가 · 언제). 한 번에 하나 */
  remove(projectId: string): Promise<void>
}
