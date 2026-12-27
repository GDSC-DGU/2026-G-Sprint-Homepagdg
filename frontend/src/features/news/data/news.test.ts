import { describe, expect, it } from 'vitest'
import type { ScheduleEvent } from '@/domain/types'
import { TeamsError } from '@/features/teams/data/repository'
import { createHttpNewsRepository } from './httpRepository'
import { categoriesOf, categoryOf, dayInMonth, neighbors, newsSections, nextDay, postedLabel, postedOn, whenLabel } from './rules'
import type { NewsPost } from './types'

const TODAY = '2026-12-25'
const post = (id: string, x: Partial<NewsPost> = {}): NewsPost => ({ id, category: '공지', title: `예시 ${id}`, content: '첫 줄\n둘째 줄', author: '운영진', createdAt: '2026-12-01T10:00:00+09:00', edited: false, startDate: null, endDate: null, ...x })
const event = (id: string, start: string, end = start, x: Partial<NewsPost> = {}) => post(id, { category: '행사', startDate: start, endDate: end, ...x })
const ids = (posts: readonly NewsPost[]) => posts.map((p) => p.id)
const plain = (text: string | null) => text?.replaceAll('\u00a0', ' ')

describe('소식 묶기', () => {
  const posts = [
    event('오늘끝', '2026-12-20', '2026-12-25'),
    event('먼날', '2027-01-22'),
    post('공지1'),
    event('어제', '2026-12-24', '2026-12-24', { category: '세션' }),
    post('정보', { category: '정보 공유' }),
    event('11월말', '2026-11-28', '2026-12-02'),
    event('작년', '2025-12-03'),
    post('공지2'),
  ]

  it('전체: 공지, 다가오는 것은 가까운 날부터, 지난 것은 최근 달부터. 오늘 끝나는 것은 아직 다가오는 쪽', () => {
    const s = newsSections(posts, null, TODAY)
    expect(ids(s.notices)).toEqual(['공지1', '공지2'])
    expect(ids(s.soon)).toEqual(['오늘끝', '먼날'])
    expect(ids(s.others)).toEqual(['정보'])
    expect(s.past.map((m) => [plain(m.label), ids(m.posts)])).toEqual([
      ['12월', ['어제']],
      ['11월', ['11월말']],
      ['2025년 12월', ['작년']],
    ])
  })

  it('분류를 고르면 그 분류만. 칩은 글이 있는 분류만, 모르는 ?cat= 은 전체', () => {
    const s = newsSections(posts, '세션', TODAY)
    expect([s.notices.length, s.soon.length, s.others.length, s.past.length]).toEqual([0, 0, 0, 1])
    expect(categoriesOf(posts)).toEqual(['공지', '세션', '행사', '정보 공유'])
    expect([categoryOf('세션'), categoryOf('스터디'), categoryOf(null)]).toEqual(['세션', null, null])
  })

  it('다음 글은 더 새로운 글, 이전 글은 더 오래된 글', () => {
    expect(neighbors(posts, '먼날')).toMatchObject({ next: { id: '오늘끝' }, prev: { id: '공지1' } })
    expect(neighbors(posts, '오늘끝').next).toBeUndefined()
    expect(neighbors(posts, '없는 글')).toEqual({})
  })
})

describe('다음 일정', () => {
  const ev = (date: string, x: Partial<ScheduleEvent> = {}): ScheduleEvent => ({ id: date, date, title: '동아리 일정', kind: 'event', place: 'community', note: '예시 설명', ...x })

  it('동아리 일정과 소식 글 가운데 가까운 것. 같은 날이면 글이 먼저라 눌러서 볼 수 있다', () => {
    expect(nextDay([ev('2027-01-22')], [event('글', '2027-01-10')], TODAY)).toMatchObject({ title: '예시 글', note: '첫 줄', postId: '글' })
    expect(nextDay([ev('2027-01-22')], [event('글', '2027-01-22')], TODAY)).toMatchObject({ postId: '글' })
    const mine = nextDay([ev('2027-01-05')], [event('글', '2027-01-10')], TODAY)
    expect(mine).toMatchObject({ title: '동아리 일정', note: '예시 설명' })
    expect(mine?.postId).toBeUndefined()
  })

  it('지난 일정과 공지는 세지 않고, 하나도 없으면 null', () => {
    expect(nextDay([ev('2026-12-01')], [event('글', '2026-12-10'), post('공지')], TODAY)).toBeNull()
  })
})

describe('날짜 표시', () => {
  it('게시일은 한국 날짜로, 올해가 아니면 해를 붙인다', () => {
    expect(plain(postedLabel({ createdAt: '2026-12-24T23:30:00Z' }, TODAY))).toBe('12월 25일 게시')
    expect(plain(postedLabel({ createdAt: '2025-12-24T10:00:00+09:00' }, TODAY))).toBe('2025년 12월 24일 게시')
    expect(plain(postedOn({ createdAt: '2026-12-01T10:00:00+09:00' }))).toBe('2026년 12월 1일')
  })

  it('달 묶음 안의 날짜와 글 화면의 일시', () => {
    expect(dayInMonth({ startDate: '2026-12-15', endDate: '2026-12-15' })).toBe('15일(화)')
    expect(dayInMonth({ startDate: '2026-12-15', endDate: '2026-12-17' })).toBe('15일(화)~17일(목)')
    expect(plain(dayInMonth({ startDate: '2026-11-30', endDate: '2026-12-01' }))).toBe('30일(월)~12월 1일(화)')
    expect(plain(whenLabel({ startDate: '2027-01-30', endDate: '2027-01-31' }))).toBe('2027년 1월 30일(토)~31일(일)')
    expect(whenLabel({ startDate: null, endDate: null })).toBeNull()
  })
})

describe('실제 서버 (API-BRD-001 · 002 · 010, board=COMMUNITY)', () => {
  const row = (n: number, x: object = {}) => ({ postId: `post_${n}`, category: 'NOTICE', title: `예시 ${n}`, content: '내용', authorName: '운영진', startDate: null, endDate: null, createdAt: `2026-12-${String(n).padStart(2, '0')}T10:00:00+09:00`, isEdited: false, ...x })
  const setup = (reply: (url: string) => [number, unknown]) => {
    const urls: string[] = []
    const fetcher = (async (url: string) => {
      urls.push(url)
      const [status, json] = reply(url)
      return new Response(JSON.stringify(json), { status })
    }) as unknown as typeof fetch
    return { urls, repo: createHttpNewsRepository({ fetcher, getAccessToken: () => 'token-1' }) }
  }
  const good = (data: unknown): [number, unknown] => [200, { success: true, data }]

  it('목록: 고정 공지와 나머지 쪽을 모두 합쳐 최신순으로', async () => {
    const { repo, urls } = setup((url) => (url.endsWith('page=0') ? good({ pinned: [row(3)], content: [row(9, { category: 'SESSION', startDate: '2026-12-29', endDate: '2026-12-29' }), row(2)], totalElements: 3, totalPages: 2 }) : good({ pinned: [row(3)], content: [row(1, { category: '모르는 값' })], totalElements: 3, totalPages: 2 })))
    const posts = await repo.all()
    expect(ids(posts)).toEqual(['post_9', 'post_3', 'post_2', 'post_1'])
    expect(posts[0]).toMatchObject({ category: '세션', startDate: '2026-12-29', author: '운영진' })
    expect(posts[3].category).toBe('기타')
    expect(urls).toEqual(['/api/v1/posts?board=COMMUNITY&size=100&page=0', '/api/v1/posts?board=COMMUNITY&size=100&page=1'])
  })

  it('글: 첨부까지. 팀원 찾기 글과 지운 글은 없는 글', async () => {
    const detail = { ...row(1), board: 'COMMUNITY', attachments: [{ fileId: 'file_1', fileName: '안내.pdf', size: 10 }] }
    expect(await setup(() => good(detail)).repo.get('post_1')).toMatchObject({ id: 'post_1', attachments: [{ id: 'file_1', name: '안내.pdf', size: 10 }] })
    const code = async (reply: [number, unknown]) => setup(() => reply).repo.get('post_1').then(() => null, (e: unknown) => (e instanceof TeamsError ? e.code : e))
    expect(await code(good({ ...detail, board: 'TEAMS' }))).toBe('NOT_FOUND')
    expect(await code([410, { success: false, code: 'POST_DELETED', message: '' }])).toBe('DELETED')
  })
})
