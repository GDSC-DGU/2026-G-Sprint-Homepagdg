import { weekday } from '@/lib/date'
import { fromKstInput, roundState, toKstInput, TRACKS, validateRoundEdit, type Recruitment, type RecruitmentInput, type RecruitmentPatch } from '../data/recruit/rounds'
import { formatPeriod } from '../ui'

/** 회차 만들기 · 수정 판의 입력값. 날짜와 시각을 따로 고른다 (한국 시간) */
export interface RoundDraft {
  cohort: string
  title: string
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  tracks: string[]
  notice: string
}

export type RoundErrors = Partial<Record<keyof RoundDraft, string>>

export const emptyRound = (cohort: number): RoundDraft => ({ cohort: String(cohort), title: `${cohort}기 일반 멤버 모집`, startDate: '', startTime: '00:00', endDate: '', endTime: '23:59', tracks: ['FE', 'BE', 'AI', 'DESIGN'], notice: '' })

export function fromRound(r: Recruitment): RoundDraft {
  const [startDate = '', startTime = '00:00'] = toKstInput(r.applyStartAt).split('T')
  const [endDate = '', endTime = '23:59'] = toKstInput(r.applyEndAt).split('T')
  return { cohort: String(r.cohort), title: r.title, startDate, startTime, endDate, endTime, tracks: [...r.tracks], notice: r.noticeMarkdown }
}

export const toRoundInput = (d: RoundDraft): RecruitmentInput => ({
  cohort: Number(d.cohort),
  title: d.title.trim(),
  applyStartAt: d.startDate ? fromKstInput(`${d.startDate}T${d.startTime}`) : '',
  applyEndAt: d.endDate ? fromKstInput(`${d.endDate}T${d.endTime}`, { end: true }) : '',
  tracks: TRACKS.filter((t) => d.tracks.includes(t)),
  noticeMarkdown: d.notice.trim(),
})

export const roundChanged = (d: RoundDraft, initial: RoundDraft) => JSON.stringify(d) !== JSON.stringify(initial)

/** 수정: 바뀐 칸만 (API-RCT-008) */
export function roundPatch(r: Recruitment, next: RecruitmentInput): RecruitmentPatch | null {
  const p: RecruitmentPatch = {}
  if (next.cohort !== r.cohort) p.cohort = next.cohort
  if (next.title !== r.title) p.title = next.title
  if (toKstInput(next.applyStartAt) !== toKstInput(r.applyStartAt)) p.applyStartAt = next.applyStartAt
  if (toKstInput(next.applyEndAt) !== toKstInput(r.applyEndAt)) p.applyEndAt = next.applyEndAt
  if (next.tracks.join() !== r.tracks.join()) p.tracks = next.tracks
  if (next.noticeMarkdown !== r.noticeMarkdown) p.noticeMarkdown = next.noticeMarkdown
  return Object.keys(p).length ? p : null
}

/** 저장소 · 서버의 칸 이름 → 이 판의 칸 */
const FIELD: Record<string, keyof RoundDraft> = { cohort: 'cohort', title: 'title', applyStartAt: 'startDate', applyEndAt: 'endDate', tracks: 'tracks', noticeMarkdown: 'notice' }
export const toRoundErrors = (fields: Record<string, string>): RoundErrors => Object.fromEntries(Object.entries(fields).map(([k, v]) => [FIELD[k] ?? k, v]))

/** 칸 검사. 이미 지난 때에 마감하는 모집은 만들 수 없다 (기간을 그대로 둔 수정은 묻지 않는다) */
export function validateRound(d: RoundDraft, round: Recruitment | null, now: number): RoundErrors {
  const input = toRoundInput(d)
  const e = toRoundErrors(validateRoundEdit(round, input))
  const moved = !round || toKstInput(input.applyEndAt) !== toKstInput(round.applyEndAt)
  if (!e.endDate && moved && Date.parse(input.applyEndAt) <= now) e.endDate = '지금보다 뒤의 날짜를 선택해 주세요.'
  return e
}

/** 다른 회차와 모집 기간이 겹치면 알리는 문장 (막지는 않는다). 마감했거나 예약을 취소한 회차는 보지 않는다 */
export function overlapNotice(d: RoundDraft, others: readonly Recruitment[], now: number): string | null {
  const { applyStartAt, applyEndAt } = toRoundInput(d)
  if (!applyStartAt || !applyEndAt) return null
  const hit = others.find((r) => !['CLOSED', 'CANCELED'].includes(roundState(r, now)) && Date.parse(applyStartAt) <= Date.parse(r.applyEndAt) && Date.parse(r.applyStartAt) <= Date.parse(applyEndAt))
  return hit ? `${hit.cohort}기 모집 기간(${formatPeriod(hit.applyStartAt, hit.applyEndAt)})과 겹칩니다.` : null
}

/** 날짜 칸 아래: 고른 날의 요일 */
export const weekdayHint = (ymd: string) => (/^\d{4}-\d{2}-\d{2}$/.test(ymd) ? `${weekday(ymd)}요일` : '달력에서 선택해 주세요.')

/** 시각 고르기: 30분마다 + 23:59 + 지금 값 */
export function timeOptions(current: string): { value: string; label: string }[] {
  const half = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
  return [...new Set([...half, '23:59', current])].sort().map((t) => ({ value: t, label: t }))
}
