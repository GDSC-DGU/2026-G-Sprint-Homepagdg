import type { ScheduleEvent } from '@/domain/types'

/** 끝난 행사(여러 날 행사는 끝난 날 기준)를 최근 것부터. 휴회는 기록이 아니므로 뺀다. records.test.ts 에 테스트 */
export function pastEvents(events: readonly ScheduleEvent[], today: string): ScheduleEvent[] {
  return events
    .filter((e) => (e.endDate ?? e.date) < today && e.kind !== 'rest')
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'ko'))
}
