import type { DashboardData } from './dashboard'

/** 대시보드 (P-ACM-03). 주인: 기초(1단계) */
export interface DashboardRepository {
  /** API-OPS-009 GET /api/v1/admin/dashboard — 지표(방문자 · 새 글 · 새 댓글) · 최근 게시글 5 · 최근 댓글 5 · 다가오는 일정 4 */
  get(): Promise<DashboardData>
}
