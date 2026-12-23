import { withoutStalePlans } from '@/content/plan'
import { HOME_SCHEDULE } from '@/content/home'
import type { ScheduleEvent } from '@/domain/types'
import { isRegularFill, REGULAR_SESSION, withRegularSessions } from '@/features/pages/community/thisWeek'
import { fill } from './homeData'

/**
 * 홈 '다가오는 일정': 오늘 이후(오늘 포함) 가까운 것부터 limit 개. 휴회와 확인되지 않은 지난 계획은 뺀다.
 * 매주 여는 정기 세션은 가장 가까운 하나만 싣는다 (세 칸이 모두 같은 말이 되지 않게).
 */
export function homeSchedule(events: readonly ScheduleEvent[], today: string, limit: number): ScheduleEvent[] {
  let regular = false
  return withRegularSessions(withoutStalePlans(events, today))
    .filter((e) => e.kind !== 'rest' && (e.endDate ?? e.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'ko'))
    .filter((e) => {
      if (!isRegularFill(e)) return true
      if (regular) return false
      regular = true
      return true
    })
    .slice(0, limit)
}

/** 일정 아래 한두 문장: 적어 둔 말 → 정기 세션이면 시각 → 장소. 아무것도 없으면 빈 글자 */
export function scheduleNote(e: ScheduleEvent): string {
  if (e.note) return e.note
  if (isRegularFill(e)) return fill(HOME_SCHEDULE.regular, { time: REGULAR_SESSION.time })
  return e.venue ? fill(HOME_SCHEDULE.venue, { venue: e.venue }) : ''
}

const md = (ymd: string) => `${+ymd.slice(5, 7)}월 ${+ymd.slice(8, 10)}일`

/** 그 기수에 연 행사의 날짜와 장소 한 줄: '11월 2일 홍익대, 12월 22일 동국대 신공학관'. 제목이 title 로 시작하는 일정만. 지난 기수 행사는 withYear 로 해도 적는다 */
export function eventWhere(events: readonly ScheduleEvent[], title: string, generation: number | undefined, withYear = false): string {
  return events
    .filter((e) => e.title.startsWith(title) && e.generation === generation)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => {
      const tail = !e.endDate || e.endDate === e.date ? '' : `~${e.date.slice(0, 7) === e.endDate.slice(0, 7) ? `${+e.endDate.slice(8, 10)}일` : md(e.endDate)}`
      return [`${withYear ? `${e.date.slice(0, 4)}년 ` : ''}${md(e.date)}${tail}`, e.venue].filter(Boolean).join(' ')
    })
    .join(', ')
}
