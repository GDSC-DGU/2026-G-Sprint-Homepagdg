import type { ScheduleEvent } from '@/domain/types'

/**
 * 일정 목록 계산. 서버가 순서를 안 맞춰 보내도 화면은 날짜순으로 보여준다.
 */

/** 오늘 이후(오늘 포함, 여러 날 행사는 끝나는 날 기준) 일정을 날짜순으로. 휴회는 기본으로 뺀다 */
export function upcomingEvents(
  events: readonly ScheduleEvent[],
  today: string,
  { includeRest = false, limit = Infinity }: { includeRest?: boolean; limit?: number } = {},
): ScheduleEvent[] {
  return events
    .filter((e) => (e.endDate ?? e.date) >= today && (includeRest || e.kind !== 'rest'))
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
    .slice(0, limit)
}

/** 지금 기수: 오늘까지 열린 일정 중 가장 최근 일정의 기수. 아직 열린 일정이 없으면 첫 일정의 기수 */
export function currentGeneration(events: readonly ScheduleEvent[], today: string): number | undefined {
  const tagged = events.filter((e) => e.generation != null).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'ko'))
  const past = tagged.filter((e) => e.date <= today)
  return (past.at(-1) ?? tagged[0])?.generation
}
