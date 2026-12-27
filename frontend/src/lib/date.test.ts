import { describe, expect, it } from 'vitest'
import { addDays, daysUntil, kstToday, weekday, koreanDay, koreanSpan } from './date'

describe('date', () => {
  it('한국 시간으로 오늘 날짜를 만든다 (UTC 15시는 한국 다음 날 0시)', () => {
    expect(kstToday(new Date('2026-10-16T14:59:00Z'))).toBe('2026-10-16')
    expect(kstToday(new Date('2026-10-16T15:00:00Z'))).toBe('2026-10-17')
  })

  it('남은 날 수와 날짜 더하기 (해가 바뀌어도)', () => {
    expect(daysUntil('2026-10-27', '2026-10-16')).toBe(11)
    expect(daysUntil('2026-10-01', '2026-10-16')).toBe(-15)
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
  })

  it('요일', () => {
    expect(weekday('2026-12-01')).toBe('화')
    expect(weekday('2027-01-30')).toBe('토')
  })
})

describe('우리말 날짜', () => {
  it("'12월 29일(화)', 여러 날이면 같은 달은 한 번만", () => {
    expect(koreanDay('2026-12-29')).toBe('12월\u00a029일(화)')
    expect(koreanSpan('2026-12-29')).toBe('12월\u00a029일(화)')
    expect(koreanSpan('2027-01-30', '2027-01-31')).toBe('1월\u00a030일(토)~31일(일)')
    expect(koreanSpan('2027-01-31', '2027-02-01')).toBe('1월\u00a031일(일)~2월\u00a01일(월)')
  })
})
