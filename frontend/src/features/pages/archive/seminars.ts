import type { Seminar } from '@/domain/types'

/** 아카이브 '세미나' 계산 (화면과 상관없는 것만). seminars.test.ts 에 테스트 */

/** 'React Native' → 'reactnative' (띄어쓰기 · 대소문자 무시, 한글은 NFC 로 맞춘다) */
const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '')

/** 제목이나 발표자에 검색어가 들어 있는지. 검색어가 비면 모두 맞다 */
export function matchesSeminar(s: Pick<Seminar, 'title' | 'speaker'>, q: string): boolean {
  const key = norm(q)
  return !key || norm(s.title).includes(key) || norm(s.speaker).includes(key)
}

/** 기수 목록 (최근 먼저) */
export const seminarGenerations = (list: readonly Seminar[]): number[] => [...new Set(list.map((s) => s.generation))].sort((a, b) => b - a)

/** 기수(없으면 전체)와 검색어에 맞는 발표. 최근 발표 먼저, 같은 날이면 제목 순 */
export const findSeminars = (list: readonly Seminar[], generation: number | undefined, q = ''): Seminar[] =>
  list
    .filter((s) => (generation === undefined || s.generation === generation) && matchesSeminar(s, q))
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'ko'))

/** '2026-05-22' → '2026.5.22' */
export const shortDay = (ymd: string) => ymd.split('-').map(Number).join('.')

/** 아카이브에서 그 발표를 찾아 둔 주소: '/archive?view=seminars&gen=3&q=제목#archive-views' */
export function seminarHref(talk: Pick<Seminar, 'generation' | 'title'>): string {
  const p = new URLSearchParams({ view: 'seminars', gen: String(talk.generation), q: talk.title })
  return `/archive?${p.toString()}#archive-views`
}
