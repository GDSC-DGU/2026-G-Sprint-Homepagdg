import { isPlanOnly } from '@/content/plan'
import type { ScheduleEvent } from '@/domain/types'
import { addDays, dayValue } from '@/lib/date'

/**
 * 4기 정기 세션: 매주 화요일 저녁 6시. 출처는 faq.json 의 when-sessions (4기 지원서).
 * 홈 '다가오는 일정'이 정기 세션 줄에 이 시간을 적는다 (scheduleRows.ts).
 */
export const REGULAR_SESSION = {
  generation: 4,
  /** 0 = 일 … 6 = 토 */
  weekday: 2,
  time: '18:00',
} as const

/** 정기 세션 일정을 채울 기간: 그 기수 첫 화요일 세션 날부터 이 날까지 (4기는 원래 데모데이였던 12.29까지. 데모데이는 01.22 홈커밍으로 미뤄졌고, 겨울 일정은 정해지면) */
const REGULAR_UNTIL: Readonly<Record<number, string>> = { 4: '2026-12-29' }

/**
 * 매주 화요일 정기 세션을 일정에 채운다 (4기 Organizer 2026-11-06: 달력에 매주 화요일 모임이 보여야 한다).
 * 그 기수의 첫 화요일 세션(공개 행사 페이지가 있는 세션)부터 REGULAR_UNTIL 까지 화요일마다 '정기 세션' 하나.
 * 그날 다른 하루짜리 일정(특강 · 발표 · MT · 휴회 …)이 있으면 그 일정이 그날 모임이라 넣지 않는다.
 * 여러 날에 걸친 기간(G-Sprint 팀별 개발 기간)은 그날 모임이 아니므로 정기 세션을 넣는다.
 * 지난 일정과 검색에는 쓰지 않고, 다가오는 일정에만 쓴다.
 */
export function withRegularSessions(events: readonly ScheduleEvent[], rule: { generation: number; weekday: number } = REGULAR_SESSION, until: string | undefined = REGULAR_UNTIL[rule.generation]): ScheduleEvent[] {
  const mine = events.filter((e) => e.generation === rule.generation)
  const first = mine.filter((e) => e.kind === 'session' && dow(e.date) === rule.weekday && !isPlanOnly(e)).sort((a, b) => a.date.localeCompare(b.date))[0]
  if (!first || !until) return [...events]
  const taken = new Set(mine.filter((e) => !isPeriod(e)).map((e) => e.date))
  const added: ScheduleEvent[] = []
  for (let d = first.date; d <= until; d = addDays(d, 7)) {
    if (taken.has(d)) continue
    added.push({ id: `regular-${rule.generation}-${d}`, date: d, title: '정기 세션', kind: 'session', place: 'community', generation: rule.generation, source: REGULAR_SOURCE })
  }
  return [...events, ...added]
}

/** 정기 세션으로 채운 일정의 출처 (isRegularFill 로 알아본다) */
const REGULAR_SOURCE = '4기 정기 세션 (매주 화요일 18:00, 4기 Organizer 2026.11.06)'
export const isRegularFill = (e: Pick<ScheduleEvent, 'source'>) => e.source === REGULAR_SOURCE

/** 여러 날에 걸친 기간인지 (G-Sprint 팀별 개발 기간 · 1박 2일 MT 등) */
const isPeriod = (e: Pick<ScheduleEvent, 'date' | 'endDate'>) => Boolean(e.endDate && e.endDate !== e.date)

const dow = (ymd: string) => new Date(dayValue(ymd)).getUTCDay()
