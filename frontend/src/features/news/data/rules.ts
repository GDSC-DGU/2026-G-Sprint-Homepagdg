import { NEWS_LIST } from '@/content/news'
import type { ScheduleEvent } from '@/domain/types'
import { fill } from '@/features/home/homeData'
import { homeSchedule, scheduleNote } from '@/features/home/scheduleRows'
import { lineOf } from '@/features/teams/data/rules'
import { koreanDate, koreanDay, koreanSpan, kstToday, weekday } from '@/lib/date'
import { NEWS_CATEGORIES, type NewsCategory, type NewsPost } from './types'

/** 전체 탭에서 먼저 보이는 공지 수 (서버의 고정 공지, 관리자 '고정' 배지와 같다) */
export const NOTICES_SHOWN = 3
/** 지난 소식에서 처음에 펴 두는 달 수 */
export const MONTHS_SHOWN = 3

type Dated = NewsPost & { startDate: string }
const isDated = (p: NewsPost): p is Dated => (p.category === '세션' || p.category === '행사') && p.startDate !== null
const lastDay = (p: Dated) => p.endDate ?? p.startDate

export interface NewsMonth {
  /** '2026-12' */
  key: string
  /** '12월', 올해가 아니면 '2025년 12월' */
  label: string
  posts: Dated[]
}
export interface NewsSections {
  notices: NewsPost[]
  /** 오늘 끝나는 것까지, 가까운 날부터 */
  soon: Dated[]
  /** 날짜가 없는 글 (정보 공유, 기타) */
  others: NewsPost[]
  /** 끝난 세션과 행사, 최근 달부터 */
  past: NewsMonth[]
}

const yearOf = (ymd: string, today: string) => (ymd.slice(0, 4) === today.slice(0, 4) ? '' : `${ymd.slice(0, 4)}년\u00a0`)

/** posts 는 최신순. category 가 null 이면 전체 */
export function newsSections(posts: readonly NewsPost[], category: NewsCategory | null, today: string): NewsSections {
  const mine = posts.filter((p) => category === null || p.category === category)
  const dated = mine.filter(isDated)
  const past: NewsMonth[] = []
  for (const p of dated.filter((x) => lastDay(x) < today).sort((a, b) => b.startDate.localeCompare(a.startDate))) {
    const key = p.startDate.slice(0, 7)
    if (past.at(-1)?.key !== key) past.push({ key, label: `${yearOf(p.startDate, today)}${+p.startDate.slice(5, 7)}월`, posts: [] })
    past.at(-1)!.posts.push(p)
  }
  return {
    notices: mine.filter((p) => p.category === '공지'),
    soon: dated.filter((x) => lastDay(x) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate)),
    others: mine.filter((p) => p.category !== '공지' && !isDated(p)),
    past,
  }
}

/** 글이 하나라도 있는 분류만 (빈 칩을 늘어놓지 않는다) */
export const categoriesOf = (posts: readonly NewsPost[]): NewsCategory[] => NEWS_CATEGORIES.filter((c) => posts.some((p) => p.category === c))

/** ?cat= 의 값. 모르는 값이면 전체 */
export const categoryOf = (value: string | null): NewsCategory | null => NEWS_CATEGORIES.find((c) => c === value) ?? null

export interface NextDay {
  when: string
  title: string
  note: string
  /** 소식 글로 올라온 일정이면 그 글 */
  postId?: string
}

/** 가장 가까운 일정 하나: 동아리 일정(events.json, 정기 세션 포함)과 소식에 올라온 세션, 행사 가운데. 같은 날이면 글이 먼저 */
export function nextDay(events: readonly ScheduleEvent[], posts: readonly NewsPost[], today: string): NextDay | null {
  const event = homeSchedule(events, today, 1)[0] as ScheduleEvent | undefined
  const post = newsSections(posts, null, today).soon[0] as Dated | undefined
  if (post && (!event || post.startDate <= event.date)) return { when: koreanSpan(post.startDate, lastDay(post)), title: post.title, note: firstLine(post), postId: post.id }
  return event ? { when: koreanSpan(event.date, event.endDate), title: event.title, note: scheduleNote(event) } : null
}

/** 목록 한 줄에 보일 본문 첫 줄 */
export const firstLine = (p: Pick<NewsPost, 'content'>) => lineOf(p.content, [])

/** '12월 1일', 올해가 아니면 '2025년 12월 1일' */
const dayLabel = (iso: string, today: string) => {
  const ymd = kstToday(new Date(iso))
  return `${yearOf(ymd, today)}${koreanDate(ymd)}`
}
/** '12월 1일 게시' */
export const postedLabel = (p: Pick<NewsPost, 'createdAt'>, today: string) => fill(NEWS_LIST.posted, { day: dayLabel(p.createdAt, today) })
/** 글 화면의 게시일: 언제 글인지 헷갈리지 않게 늘 해까지 */
export const postedOn = (p: Pick<NewsPost, 'createdAt'>) => {
  const ymd = kstToday(new Date(p.createdAt))
  return `${ymd.slice(0, 4)}년\u00a0${koreanDate(ymd)}`
}

/** 달 묶음 안의 날짜: '15일(화)', 여러 날이면 '3일(화)~5일(목)', 달을 넘기면 '30일(월)~12월 1일(화)' */
export function dayInMonth({ startDate, endDate }: { startDate: string; endDate: string | null }): string {
  const day = (ymd: string) => `${+ymd.slice(8, 10)}일(${weekday(ymd)})`
  if (!endDate || endDate === startDate) return day(startDate)
  return `${day(startDate)}~${startDate.slice(0, 7) === endDate.slice(0, 7) ? day(endDate) : koreanDay(endDate)}`
}

/** 글 화면의 일시. 해까지 적는다 */
export const whenLabel = (p: Pick<NewsPost, 'startDate' | 'endDate'>) => (p.startDate ? `${p.startDate.slice(0, 4)}년\u00a0${koreanSpan(p.startDate, p.endDate ?? undefined)}` : null)

/** 이 글의 다음 글(더 새로운)과 이전 글(더 오래된). posts 는 최신순 */
export function neighbors(posts: readonly NewsPost[], id: string): { next?: NewsPost; prev?: NewsPost } {
  const i = posts.findIndex((p) => p.id === id)
  return i < 0 ? {} : { next: posts[i - 1], prev: posts[i + 1] }
}
