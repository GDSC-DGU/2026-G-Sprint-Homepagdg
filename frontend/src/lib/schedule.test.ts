import { describe, expect, it } from 'vitest'
import type { ScheduleEvent } from '@/domain/types'
import { currentGeneration, upcomingEvents } from './schedule'

const ev = (id: string, date: string, kind: ScheduleEvent['kind'] = 'event', endDate?: string): ScheduleEvent => ({
  id,
  date,
  endDate,
  title: id,
  kind,
  place: 'community',
})

describe('upcomingEvents', () => {
  const list = [ev('c', '2026-12-29'), ev('rest', '2026-10-20', 'rest'), ev('a', '2026-10-27'), ev('old', '2026-09-01'), ev('multi', '2026-10-10', 'event', '2026-10-16')]

  it('날짜순으로 정렬하고 지난 일정과 휴회를 뺀다', () => {
    expect(upcomingEvents(list, '2026-10-16').map((e) => e.id)).toEqual(['multi', 'a', 'c'])
  })

  it('여러 날 행사는 끝나는 날까지 남는다', () => {
    expect(upcomingEvents(list, '2026-10-17').map((e) => e.id)).toEqual(['a', 'c'])
  })

  it('휴회를 넣고 개수를 자를 수 있다', () => {
    expect(upcomingEvents(list, '2026-10-17', { includeRest: true, limit: 2 }).map((e) => e.id)).toEqual(['rest', 'a'])
  })
})

describe('currentGeneration', () => {
  it('오늘까지 열린 가장 최근 일정의 기수. 아직 열린 일정이 없으면 첫 일정의 기수', () => {
    const list = [{ ...ev('b', '2026-10-13'), generation: 4 }, { ...ev('a', '2026-05-12'), generation: 3 }, ev('c', '2026-11-02')]
    expect(currentGeneration(list, '2026-10-17')).toBe(4)
    expect(currentGeneration(list, '2026-07-01')).toBe(3)
    expect(currentGeneration(list, '2025-01-01')).toBe(3)
    expect(currentGeneration([], '2026-10-17')).toBeUndefined()
  })
})
