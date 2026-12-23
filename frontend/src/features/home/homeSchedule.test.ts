import { describe, expect, it } from 'vitest'
import { EVENTS } from '@/content'
import type { ScheduleEvent } from '@/domain/types'
import { eventWhere, homeSchedule, scheduleNote } from './homeSchedule'

const PAGE = 'https://gdg.community.dev/events/details/x/'
const ev = (id: string, date: string, extra: Partial<ScheduleEvent> = {}): ScheduleEvent => ({ id, date, title: id, kind: 'event', place: 'community', generation: 4, source: PAGE, ...extra })

describe('홈 다가오는 일정', () => {
  it('오늘부터 가까운 것 세 개. 지난 일정과 휴회는 뺀다', () => {
    const list = [ev('past', '2027-01-01'), ev('rest', '2027-01-05', { kind: 'rest' }), ev('c', '2027-03-03'), ev('a', '2027-01-04'), ev('b', '2027-02-02'), ev('d', '2027-04-04')]
    expect(homeSchedule(list, '2027-01-04', 3).map((e) => e.id)).toEqual(['a', 'b', 'c'])
  })

  it('여러 날 행사는 마지막 날까지 보인다', () => {
    expect(homeSchedule([ev('thon', '2027-01-30', { endDate: '2027-01-31' })], '2027-01-31', 3).map((e) => e.id)).toEqual(['thon'])
  })

  it('매주 여는 정기 세션은 가장 가까운 하나만', () => {
    const list = homeSchedule(EVENTS, '2026-11-04', 3)
    expect(list.filter((e) => e.title === '정기 세션').length).toBeLessThanOrEqual(1)
    expect(list).toHaveLength(3)
  })
})

describe('일정 아래 한두 문장', () => {
  it('적어 둔 말 → 장소 → 없음', () => {
    expect(scheduleNote(ev('a', '2027-01-01', { note: '이틀 동안 엽니다.', venue: '동국대' }))).toBe('이틀 동안 엽니다.')
    expect(scheduleNote(ev('a', '2027-01-01', { venue: '동국대' }))).toBe('동국대에서 진행합니다.')
    expect(scheduleNote(ev('a', '2027-01-01'))).toBe('')
  })
  it('정기 세션은 시각', () => {
    const regular = homeSchedule(EVENTS, '2026-12-23', 3).find((e) => e.title === '정기 세션')
    expect(regular && scheduleNote(regular)).toBe('18:00에 시작합니다.')
  })
})

describe('행사가 열린 날과 장소', () => {
  it('그 기수의 같은 행사만 날짜 순서로 잇는다', () => {
    const list = [ev('2', '2026-12-22', { title: '동홍동락 2차', venue: '동국대' }), ev('1', '2026-11-02', { title: '동홍동락 1차', venue: '홍익대' }), ev('0', '2025-11-02', { title: '동홍동락', generation: 3 })]
    expect(eventWhere(list, '동홍동락', 4)).toBe('11월 2일 홍익대, 12월 22일 동국대')
    expect(eventWhere([ev('t', '2027-01-30', { title: '동지톤', endDate: '2027-01-31', venue: '동국대' })], '동지톤', 4)).toBe('1월 30일~31일 동국대')
    expect(eventWhere(list, '동홍동락', 3, true)).toBe('2025년 11월 2일')
  })
})
