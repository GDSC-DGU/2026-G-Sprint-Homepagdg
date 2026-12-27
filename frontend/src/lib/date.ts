/**
 * 날짜는 모두 한국 시간 기준 'YYYY-MM-DD' 문자열로 다룬다.
 * Date 객체를 바로 쓰면 보는 사람 컴퓨터의 시간대에 따라 하루씩 밀릴 수 있어서다.
 */

const WEEKDAYS = '일월화수목금토'

/** 지금 한국 날짜 */
export function kstToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now)
}

/** 'YYYY-MM-DD' → 그날 0시(UTC) 밀리초. 날짜끼리 빼기용 */
export function dayValue(ymd: string): number {
  return Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10))
}

/** 날짜 더하기: ('2026-12-30', 3) → '2027-01-02' */
export const addDays = (ymd: string, n: number) => new Date(dayValue(ymd) + n * 86_400_000).toISOString().slice(0, 10)

export const isYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)

/** 남은 날 수. 오늘이면 0, 지났으면 음수 */
export function daysUntil(target: string, today: string): number {
  return Math.round((dayValue(target) - dayValue(today)) / 86_400_000)
}

/** '10.27' */
export const monthDay = (ymd: string) => `${ymd.slice(5, 7)}.${ymd.slice(8, 10)}`

/** '2027.3.5'. 새 디자인의 짧은 날짜 */
export const dotDate = (ymd: string) => `${+ymd.slice(0, 4)}.${+ymd.slice(5, 7)}.${+ymd.slice(8, 10)}`

/** '화' */
export const weekday = (ymd: string) => WEEKDAYS[new Date(dayValue(ymd)).getUTCDay()]

/** '12월 29일'. 달과 날 사이는 줄이 바뀌지 않는다 */
export const koreanDate = (ymd: string) => `${+ymd.slice(5, 7)}월\u00a0${+ymd.slice(8, 10)}일`

/** '12월 29일(화)' */
export const koreanDay = (ymd: string) => `${koreanDate(ymd)}(${weekday(ymd)})`

/** 하루면 '12월 29일(화)', 여러 날이면 '1월 30일(토)~31일(일)' (달이 바뀌면 뒤에도 달을 쓴다) */
export function koreanSpan(start: string, end?: string): string {
  if (!end || end === start) return koreanDay(start)
  const tail = start.slice(0, 7) === end.slice(0, 7) ? `${+end.slice(8, 10)}일(${weekday(end)})` : koreanDay(end)
  return `${koreanDay(start)}~${tail}`
}
