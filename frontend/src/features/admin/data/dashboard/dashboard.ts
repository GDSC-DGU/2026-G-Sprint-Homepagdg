import type { ScheduleEvent } from '@/domain/types'
import { isNew } from '@/features/teams/data/rules'
import { kstToday } from '@/lib/date'
import { upcomingEvents } from '@/lib/schedule'
import type { AdminComment, AdminPost, BoardId } from '../boards/types'
import type { IsoTime, Ymd } from '../common/types'
import type { Recruitment } from '../recruit/rounds'

/**
 * 대시보드 계산 (P-ACM-03, F-OPS-002, API-OPS-009). 화면 없이 계산만 한다 (테스트: dashboard.test.ts).
 * '새로운' 기준은 조회 시점부터 최근 24시간 (공개 /teams 의 'N 새 글'과 같은 규칙, teams/data/rules.ts isNew).
 */
export const NEW_WINDOW_HOURS = 24
/** 최근 게시글 · 댓글 최대 개수 */
export const RECENT_LIMIT = 5
/** 다가오는 일정 최대 개수 */
export const SCHEDULE_LIMIT = 4

/** API-OPS-009 의 board 값 */
export type DashboardBoard = 'TEAMS' | 'COMMUNITY'
export const toDashboardBoard = (b: BoardId): DashboardBoard => (b === 'teams' ? 'TEAMS' : 'COMMUNITY')
export const fromDashboardBoard = (b: DashboardBoard): BoardId => (b === 'TEAMS' ? 'teams' : 'community')

export interface RecentPost {
  postId: string
  board: DashboardBoard
  title: string
  createdAt: IsoTime
}

export interface RecentComment {
  commentId: string
  /** 댓글이 달린 게시글 (눌러서 그 글을 연다) */
  postId: string
  board: DashboardBoard
  content: string
  createdAt: IsoTime
}

export interface UpcomingSchedule {
  scheduleId: string
  title: string
  startAt: IsoTime
  endAt: IsoTime
}

/**
 * API-OPS-009 응답 data. id 는 관리자 예시 데이터의 글자 id (서버는 숫자 id).
 * 방문자 수는 API-OPS-010 기록을 서버가 집계한다: 예시 저장소에는 방문 기록이 없어 null ('–' · 서버 연결 후 표시, 2026-12-14 결정)
 */
export interface DashboardData {
  stats: {
    visitors: { today: number | null; thisWeek: number | null }
    newPostCount: number
    newCommentCount24h: number
  }
  recentPosts: RecentPost[]
  recentComments: RecentComment[]
  upcomingSchedules: UpcomingSchedule[]
}

/** 글 앞부분 (줄바꿈은 띄어쓰기로). 화면이 댓글 내용을 줄여 보여 줄 때 */
export function excerpt(text: string, max = 40): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat
}

/** 대시보드가 게시판에서 읽는 것. 예시 데이터의 store 칸도, 서버에서 받은 목록도 이 모양이다 (deleted 가 없으면 살아 있는 글) */
export interface BoardsView {
  posts: readonly (Pick<AdminPost, 'id' | 'board' | 'category' | 'title' | 'createdAt' | 'startDate' | 'endDate'> & Partial<Pick<AdminPost, 'deleted'>>)[]
  comments: readonly (Pick<AdminComment, 'id' | 'board' | 'postId' | 'content' | 'createdAt'> & Partial<Pick<AdminComment, 'deleted'>>)[]
}

/** 게시판 요약: 최근 24시간 새 글 · 새 댓글 수와 최근 5개씩 (Teams · Community 합쳐 최신순, 삭제 제외) */
export function summarizeBoards(boards: BoardsView, now: number, { limit = RECENT_LIMIT } = {}) {
  const livePosts = boards.posts.filter((p) => !p.deleted)
  // 글을 지우면 그 댓글도 뺀다 (서버 목록에는 지운 글의 댓글이 처음부터 없다)
  const deletedPosts = new Set(boards.posts.filter((p) => p.deleted).map((p) => p.id))
  const liveComments = boards.comments.filter((c) => !c.deleted && !deletedPosts.has(c.postId))
  const fresh = (at: string) => isNew(at, now)
  const newest = <T extends { createdAt: string }>(a: T, b: T) => b.createdAt.localeCompare(a.createdAt)

  return {
    newPostCount: livePosts.filter((p) => fresh(p.createdAt)).length,
    newCommentCount24h: liveComments.filter((c) => fresh(c.createdAt)).length,
    recentPosts: [...livePosts]
      .sort(newest)
      .slice(0, limit)
      .map((p): RecentPost => ({ postId: p.id, board: toDashboardBoard(p.board), title: p.title, createdAt: p.createdAt })),
    recentComments: [...liveComments]
      .sort(newest)
      .slice(0, limit)
      .map((c): RecentComment => ({ commentId: c.id, postId: c.postId, board: toDashboardBoard(c.board), content: c.content, createdAt: c.createdAt })),
  }
}

/** ISO 시각 → 그날 날짜 (KST) */
const kstDay = (iso: string): Ymd => kstToday(new Date(iso))
/** 날짜(KST) → 그날 시작 · 끝 시각 */
const startOf = (d: Ymd): IsoTime => `${d}T00:00:00+09:00`
const endOf = (d: Ymd): IsoTime => `${d}T23:59:59+09:00`

/**
 * 오늘 이후 일정 4개 (기준은 홈 캘린더 F-HOM-004 와 같다, 가까운 일정부터):
 * - 동아리 일정(src/content/events.json, 휴회 제외) + 관리자가 쓴 Community 세션 · 행사 글의 기간
 * - 게시 예약 · 모집 중인 모집 회차의 지원 마감일 ('N기 지원 마감', API-RCT-006)
 * 같은 날이면 지원 마감을 먼저 (놓치면 안 되는 것).
 */
export function dashboardSchedule(events: readonly ScheduleEvent[], boards: BoardsView, rounds: readonly Pick<Recruitment, 'rid' | 'cohort' | 'status' | 'applyEndAt'>[], today: Ymd, limit = SCHEDULE_LIMIT): UpcomingSchedule[] {
  type Item = { scheduleId: string; date: Ymd; endDate: Ymd; title: string; deadline: boolean }
  const fromCalendar: Item[] = upcomingEvents(events, today).map((e) => ({ scheduleId: `cal-${e.id}`, date: e.date, endDate: e.endDate ?? e.date, title: e.title, deadline: false }))
  // 동아리 일정에서 옮겨 온 글(같은 날 · 같은 제목)은 한 번만
  const onCalendar = new Set(fromCalendar.map((e) => `${e.date}|${e.title}`))
  const fromPosts: Item[] = boards.posts
    .filter((p) => !p.deleted && p.board === 'community' && (p.category === '세션' || p.category === '행사') && p.startDate && (p.endDate ?? p.startDate) >= today)
    .filter((p) => !onCalendar.has(`${p.startDate}|${p.title}`))
    .map((p) => ({ scheduleId: `post-${p.id}`, date: p.startDate!, endDate: p.endDate ?? p.startDate!, title: p.title, deadline: false }))
  const fromRecruit: Item[] = rounds
    .filter((r) => (r.status === 'SCHEDULED' || r.status === 'OPEN') && kstDay(r.applyEndAt) >= today)
    .map((r) => ({ scheduleId: `recruit-${r.rid}`, date: kstDay(r.applyEndAt), endDate: kstDay(r.applyEndAt), title: `${r.cohort}기 지원 마감`, deadline: true }))

  return [...fromCalendar, ...fromPosts, ...fromRecruit]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.deadline === b.deadline ? a.title.localeCompare(b.title) : a.deadline ? -1 : 1))
    .slice(0, limit)
    .map((x) => ({ scheduleId: x.scheduleId, title: x.title, startAt: startOf(x.date), endAt: endOf(x.endDate) }))
}
