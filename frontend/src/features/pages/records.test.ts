import { describe, expect, it } from 'vitest'
import type { ScheduleEvent } from '@/domain/types'
import { pastEvents } from './records'

const ev = (id: string, date: string, kind: ScheduleEvent['kind'], generation?: number, endDate?: string): ScheduleEvent => ({
  id,
  date,
  endDate,
  title: id,
  kind,
  place: 'community',
  generation,
})

describe('pastEvents', () => {
  const list = [
    ev('a', '2025-11-06', 'session', 3),
    ev('rest', '2025-10-20', 'rest', 3),
    ev('future', '2026-10-27', 'sprint', 4),
    ev('multi', '2026-10-15', 'event', 4, '2026-10-17'),
    ev('b', '2026-09-15', 'recruit', 4),
  ]

  it('끝난 행사만 최근 것부터, 휴회는 뺀다', () => {
    expect(pastEvents(list, '2026-10-17').map((e) => e.id)).toEqual(['b', 'a'])
  })

  it('여러 날 행사는 끝난 다음 날부터 기록이 된다', () => {
    expect(pastEvents(list, '2026-10-18').map((e) => e.id)).toEqual(['multi', 'b', 'a'])
  })

  it('빈 목록도 그대로 다룬다', () => {
    expect(pastEvents([], '2026-10-17')).toEqual([])
  })
})
