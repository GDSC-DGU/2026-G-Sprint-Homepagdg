import { EVENTS } from '@/content'
import { kstToday } from '@/lib/date'
import type { BoardsRepository } from '../boards/repository'
import { respond, type MockContext } from '../common/mockContext'
import { dashboardSchedule, summarizeBoards, type BoardsView } from './dashboard'
import type { DashboardRepository } from './repository'

/** 서버 게시판에서 읽는 최신 글 · 댓글 수 (게시판마다). 하루 새 글을 세기에 넉넉하다 */
const LIVE_LATEST = 50

/** 서버 게시판의 최신 글과 댓글 */
async function latestOf(boards: BoardsRepository): Promise<BoardsView> {
  const page = { page: 1, pageSize: LIVE_LATEST }
  const [teams, community, teamsComments, communityComments] = await Promise.all([boards.listPosts('teams', page), boards.listPosts('community', page), boards.listComments('teams', page), boards.listComments('community', page)])
  return { posts: [...teams.items, ...community.items], comments: [...teamsComments.items, ...communityComments.items] }
}

/**
 * 대시보드 예시 저장소: 게시글 · 댓글은 게시판 구역의 store 데이터를 그대로 읽고(관리자가 지우면 바로 반영),
 * 일정은 저장소의 실제 일정(src/content/events.json) + 관리자 게시글 기간 + 모집 중인 회차의 지원 마감.
 * 게시판을 실제 서버에 붙였으면(liveBoards) 글과 댓글은 서버의 최신 목록에서 읽는다.
 * 방문자 수는 방문 기록(API-OPS-010)이 없어 null.
 */
export function createMockDashboardRepository(ctx: MockContext, liveBoards?: BoardsRepository): DashboardRepository {
  const summary = (boards: BoardsView) => {
    const now = ctx.now()
    const { newPostCount, newCommentCount24h, recentPosts, recentComments } = summarizeBoards(boards, now)
    return {
      stats: { visitors: { today: null, thisWeek: null }, newPostCount, newCommentCount24h },
      recentPosts,
      recentComments,
      upcomingSchedules: dashboardSchedule(EVENTS, boards, ctx.store.get('recruit').rounds.map((r) => r.recruitment), kstToday(new Date(now))),
    }
  }
  return {
    get: async () => (liveBoards ? summary(await latestOf(liveBoards)) : respond(() => summary(ctx.store.get('boards')))),
  }
}
