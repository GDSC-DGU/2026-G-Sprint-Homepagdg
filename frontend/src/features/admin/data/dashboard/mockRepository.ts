import { EVENTS } from '@/content'
import { kstToday } from '@/lib/date'
import { respond, type MockContext } from '../common/mockContext'
import { dashboardSchedule, summarizeBoards } from './dashboard'
import type { DashboardRepository } from './repository'

/**
 * 대시보드 예시 저장소: 게시글 · 댓글은 게시판 구역의 store 데이터를 그대로 읽고(관리자가 지우면 바로 반영),
 * 일정은 저장소의 실제 일정(src/content/events.json) + 관리자 게시글 기간 + 모집 중인 회차의 지원 마감.
 * 방문자 수는 방문 기록(API-OPS-010)이 없어 null.
 */
export function createMockDashboardRepository(ctx: MockContext): DashboardRepository {
  return {
    get: () =>
      respond(() => {
        const now = ctx.now()
        const { newPostCount, newCommentCount24h, recentPosts, recentComments } = summarizeBoards(ctx.store.get('boards'), now)
        return {
          stats: { visitors: { today: null, thisWeek: null }, newPostCount, newCommentCount24h },
          recentPosts,
          recentComments,
          upcomingSchedules: dashboardSchedule(EVENTS, ctx.store.get('boards'), ctx.store.get('recruit').rounds.map((r) => r.recruitment), kstToday(new Date(now))),
        }
      }),
  }
}
