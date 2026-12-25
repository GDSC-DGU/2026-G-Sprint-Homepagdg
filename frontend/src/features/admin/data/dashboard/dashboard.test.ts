import { beforeAll, describe, expect, it } from 'vitest'
import { EVENTS } from '@/content'
import type { ScheduleEvent } from '@/domain/types'
import { isNew } from '@/features/teams/data/rules'
import { createSampleSeed } from '@/features/teams/data/sampleSeed'
import { createSessionStore } from '../auth/session'
import { createBoardsSeed } from '../boards/seed'
import type { BoardsRepository } from '../boards/repository'
import type { BoardsState, CommentRow, PostRow } from '../boards/types'
import { setMockOptions } from '../common/mockContext'
import { createMockAdminRepositories } from '../repositories'
import { createAdminStore, memoryStorage } from '../store'
import { dashboardSchedule, excerpt, fromDashboardBoard, summarizeBoards, toDashboardBoard } from './dashboard'

const NOW = Date.parse('2026-11-01T03:00:00Z')
beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))

const ev = (id: string, date: string, extra: Partial<ScheduleEvent> = {}): ScheduleEvent => ({ id, date, title: id, kind: 'event', place: 'community', ...extra })

describe('대시보드 게시판 요약 (API-OPS-009)', () => {
  const boards = createBoardsSeed({ now: NOW })
  const sampleBoards = createBoardsSeed({ now: NOW, sample: true })

  it('Teams · Community 를 합쳐 최신순 5개, 삭제 제외. board 는 TEAMS · COMMUNITY', () => {
    const sum = summarizeBoards(sampleBoards, NOW)
    expect(sum.recentPosts).toHaveLength(5)
    const times = sum.recentPosts.map((p) => p.createdAt)
    expect([...times].sort().reverse()).toEqual(times)
    expect(new Set(sum.recentPosts.map((p) => p.board))).toEqual(new Set(['TEAMS', 'COMMUNITY']))
    expect(sum.recentComments).toHaveLength(5)
    expect(Object.keys(sum.recentComments[0]).sort()).toEqual(['board', 'commentId', 'content', 'createdAt', 'postId'])
    expect(fromDashboardBoard(toDashboardBoard('community'))).toBe('community')
  })

  it("새로운 게시글 · 댓글 수는 최근 24시간, 두 게시판 합계 (공개 /teams 'N 새 글'과 같은 규칙)", () => {
    const sum = summarizeBoards(boards, NOW)
    const pub = createSampleSeed('2026-11-01', NOW)
    const community = boards.posts.filter((p) => p.board === 'community' && !p.deleted && isNew(p.createdAt, NOW)).length
    expect(sum.newPostCount).toBe(pub.posts.filter((p) => isNew(p.createdAt, NOW)).length + community)
    expect(sum.newPostCount).toBeGreaterThan(0)
    expect(sum.newCommentCount24h).toBeGreaterThanOrEqual(pub.comments.filter((c) => isNew(c.createdAt, NOW)).length)
  })

  it('게시글을 지우면 그 글과 달린 댓글이 대시보드에서 빠진다', () => {
    const newest = summarizeBoards(boards, NOW).recentPosts[0]
    const deleted: BoardsState = {
      posts: boards.posts.map((p) => (p.id === newest.postId ? { ...p, deleted: { by: { kind: 'system', name: '시스템' }, at: '' } } : p)),
      comments: boards.comments,
    }
    const sum = summarizeBoards(deleted, NOW)
    expect(sum.recentPosts.some((p) => p.postId === newest.postId)).toBe(false)
    expect(sum.recentComments.some((c) => c.postId === newest.postId)).toBe(false)
  })

  it('내용 일부는 줄바꿈을 펴고 40자에서 자른다', () => {
    expect(excerpt('첫 줄\n둘째 줄')).toBe('첫 줄 둘째 줄')
    expect(excerpt('가'.repeat(50))).toBe(`${'가'.repeat(40)}…`)
  })
})

describe('대시보드 다가오는 일정 (API-OPS-009 upcomingSchedules)', () => {
  const empty: BoardsState = { posts: [], comments: [] }

  it('오늘 이후 4개, 휴회 · 지난 일정 제외, 가까운 순. 시각은 KST 그날 시작 · 끝', () => {
    const events = [ev('past', '2026-10-01'), ev('rest', '2026-11-10', { kind: 'rest' }), ev('c', '2026-12-01'), ev('a', '2026-11-02', { endDate: '2026-11-03' }), ev('b', '2026-11-20'), ev('d', '2026-12-15'), ev('e', '2026-12-22')]
    const items = dashboardSchedule(events, empty, [], '2026-11-01')
    expect(items.map((x) => x.scheduleId)).toEqual(['cal-a', 'cal-b', 'cal-c', 'cal-d'])
    expect(items[0]).toEqual({ scheduleId: 'cal-a', title: 'a', startAt: '2026-11-02T00:00:00+09:00', endAt: '2026-11-03T23:59:59+09:00' })
  })

  it('관리자 Community 세션 · 행사 글의 기간과 모집 중인 회차의 마감을 더한다 (같은 날이면 마감 먼저, 마감한 회차는 뺌)', () => {
    const boards = createBoardsSeed({ now: NOW })
    const withPost: BoardsState = {
      posts: [{ ...boards.posts[0], id: 'new', board: 'community', category: '행사', title: '새 행사', startDate: '2026-11-20', endDate: '2026-11-21', deleted: null }],
      comments: [],
    }
    const rounds = [
      { rid: 'rct_5', cohort: 5, status: 'OPEN' as const, applyEndAt: '2026-11-20T23:59:59+09:00' },
      { rid: 'rct_4', cohort: 4, status: 'CLOSED' as const, applyEndAt: '2026-11-25T23:59:59+09:00' },
    ]
    const items = dashboardSchedule([ev('a', '2026-11-02')], withPost, rounds, '2026-11-01')
    expect(items.map((x) => x.title)).toEqual(['a', '5기 지원 마감', '새 행사'])
    expect(items[2]).toMatchObject({ scheduleId: 'post-new', endAt: '2026-11-21T23:59:59+09:00' })
  })

  it('동아리 일정에서 옮겨 온 seed 글은 일정과 겹쳐 두 번 나오지 않는다', () => {
    const boards = createBoardsSeed({ now: NOW })
    const items = dashboardSchedule(EVENTS, boards, [], '2026-11-01')
    expect(items.length).toBeGreaterThan(0)
    expect(items.every((x) => x.scheduleId.startsWith('cal-'))).toBe(true)
    expect(new Set(items.map((x) => `${x.startAt}|${x.title}`)).size).toBe(items.length)
  })
})

describe('대시보드 예시 저장소 = 게시판 store 를 같이 읽는다', () => {
  it('방문자 수는 방문 기록이 없어 null, 게시판 관리에서 지우면 대시보드도 바로 바뀐다', async () => {
    const storage = memoryStorage()
    const store = createAdminStore({ storage, now: () => NOW })
    const session = createSessionStore(storage)
    const repos = createMockAdminRepositories({ store, session, now: () => NOW })
    await repos.auth.enter('user-admin-a')
    const before = await repos.dashboard.get()
    expect(before.stats.visitors).toEqual({ today: null, thisWeek: null })
    expect(before.upcomingSchedules.length).toBeLessThanOrEqual(4)
    const target = before.recentPosts[0]
    await repos.boards.deletePosts([target.postId])
    const after = await repos.dashboard.get()
    expect(after.recentPosts.some((p) => p.postId === target.postId)).toBe(false)
    expect(store.get('boards').posts.find((p) => p.id === target.postId)?.deleted?.by).toMatchObject({ kind: 'admin', name: '운영진A' })
  })

  it('게시판을 실제 서버에 붙이면 예시 글 대신 서버의 최신 글과 댓글을 읽는다. 오래된 글의 새 댓글도 센다', async () => {
    const storage = memoryStorage()
    const store = createAdminStore({ storage, now: () => NOW })
    const session = createSessionStore(storage)
    const at = new Date(NOW - 3_600_000).toISOString()
    const page = <T>(items: T[]) => Promise.resolve({ items, total: items.length, page: 1, pageSize: 50, totalPages: 1 })
    const row = { id: 'post_1', board: 'teams', category: '스터디', title: '서버의 글', content: '', authorName: '예시 멤버 01', byAdmin: false, createdAt: at, views: 0, recruitStatus: null, startDate: null, endDate: null, attachments: [], commentCount: 0, posted: null, edited: null } satisfies PostRow
    const note = { id: 'comment_1', board: 'community', postId: 'post_old', postTitle: '오래된 글', authorName: '예시 멤버 02', content: '서버의 댓글', createdAt: at } satisfies CommentRow
    const unused = () => Promise.reject(new Error('부르지 않는다'))
    const live: BoardsRepository = {
      listPosts: (board) => page(board === 'teams' ? [row] : []),
      listComments: (board) => page(board === 'community' ? [note] : []),
      getPost: unused,
      createPost: unused,
      updatePost: unused,
      deletePosts: unused,
      deleteComments: unused,
    }
    const repos = createMockAdminRepositories({ store, session, now: () => NOW, boards: live })
    expect(repos.boards).toBe(live)
    expect(await repos.dashboard.get()).toMatchObject({
      stats: { newPostCount: 1, newCommentCount24h: 1 },
      recentPosts: [{ postId: 'post_1', board: 'TEAMS', title: '서버의 글' }],
      recentComments: [{ commentId: 'comment_1', postId: 'post_old', board: 'COMMUNITY' }],
    })
  })
})
