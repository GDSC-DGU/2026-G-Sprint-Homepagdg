import { RECRUIT_END, RECRUIT_FAQ, RECRUIT_HERO, type HeroState } from '@/content/recruits'
import type { RecruitStatus } from '@/content/recruitingStatus'
import type { Faq } from '@/domain/types'
import { fill } from '@/features/home/homeData'
import { koreanDate, koreanDay } from '@/lib/date'

/**
 * 모집 상태를 지원하기 화면의 말로 바꾼다 (recruits.test.ts 에 테스트). 상태는 content/recruitingStatus.ts 가 정하고, 문장은 content/recruits.ts 에 있다.
 *
 * | 상태 | 첫 화면 제목 | 버튼 |
 * |---|---|---|
 * | unscheduled | 같이 만들고 배울 5기를 기다립니다 | 인스타그램에서 소식 받기 |
 * | soon | 5기 모집을 2월 20일에 시작합니다 | 인스타그램에서 소식 받기 |
 * | open | 같이 만들고 배울 5기를 모집합니다 | 지원서 작성하기 (지원서 주소가 없으면 인스타그램에서 공지 보기) |
 * | open, 마감하는 날 | 5기 모집을 오늘 마감합니다 | 지원서 작성하기 |
 * | ended | 5기 모집을 마감했습니다 | 인스타그램에서 소식 받기 |
 */

/** 지원서를 어디서 받는지: 사이트 안(form) · 바깥 주소(outside) · 아직 갈 곳 없음(none) */
export type FormPlace = 'form' | 'outside' | 'none'

export function heroState(st: Pick<RecruitStatus, 'state' | 'daysLeft' | 'checking'>): HeroState {
  if (st.checking) return 'checking'
  return st.state === 'open' && st.daysLeft === 0 ? 'lastDay' : st.state
}

/** '3월 5일(금) 23:59'. 시각을 모르면 날짜만 */
export const endText = (st: Pick<RecruitStatus, 'deadline' | 'deadlineTime'>): string => (st.deadline ? `${koreanDay(st.deadline)}${st.deadlineTime ? ` ${st.deadlineTime}` : ''}` : '')

/** '2027.2.20'. 다른 화면과 같은 짧은 날짜 */
const dot = (ymd: string) => `${+ymd.slice(0, 4)}.${+ymd.slice(5, 7)}.${+ymd.slice(8, 10)}`

/** '2027.2.20~3.5' (같은 해면 뒤에서 해를 뺀다) */
export function dotSpan(start: string, end?: string): string {
  if (!end || end === start) return dot(start)
  return `${dot(start)}~${start.slice(0, 4) === end.slice(0, 4) ? dot(end).slice(5) : dot(end)}`
}

/** 문장 속 기간 '2027년 2월 20일부터 3월 5일 23:59' */
export function longSpan(st: Pick<RecruitStatus, 'opensAt' | 'deadline' | 'deadlineTime'>): string {
  if (!st.deadline) return ''
  const year = (ymd: string) => `${ymd.slice(0, 4)}년 `
  const end = `${st.opensAt?.slice(0, 4) === st.deadline.slice(0, 4) ? '' : year(st.deadline)}${koreanDate(st.deadline)}${st.deadlineTime ? ` ${st.deadlineTime}` : ''}`
  return st.opensAt ? `${year(st.opensAt)}${koreanDate(st.opensAt)}부터 ${end}` : end
}

/** 첫 화면 제목 두 줄과 설명 두 줄 */
export function heroText(st: RecruitStatus, place: FormPlace): { state: HeroState; title: string[]; lines: string[] } {
  const state = heroState(st)
  const vars = {
    gen: st.generation,
    start: st.opensAt ? koreanDate(st.opensAt) : '',
    end: state === 'soon' && st.deadline ? koreanDate(st.deadline) : endText(st),
    days: st.daysLeft ?? '',
    today: st.deadlineTime ? `오늘 ${st.deadlineTime}` : '오늘',
  }
  let lines: string[] = [...RECRUIT_HERO.lines[state]]
  if (state === 'soon' && !st.deadline) lines[0] = RECRUIT_HERO.soonNoDeadline
  if (state === 'open' && !st.deadline) lines = [RECRUIT_HERO.openNoDeadline]
  if (state === 'open' && place === 'none') lines = [lines[0], RECRUIT_HERO.noForm]
  if (state === 'lastDay' && place !== 'form') lines = place === 'none' ? [lines[0], RECRUIT_HERO.noForm] : [lines[0]]
  if (state === 'ended' && place !== 'form') lines[1] = RECRUIT_HERO.endedOutside
  return { state, title: RECRUIT_HERO.title[state].map((t) => fill(t, vars)), lines: lines.map((t) => fill(t, vars)) }
}

/** 마지막 권유의 글 */
export function endContent(st: RecruitStatus, place: FormPlace, handle: string): { title: string[]; body: string[] } {
  const open = st.state === 'open'
  const text = open ? RECRUIT_END.open : st.state === 'ended' ? RECRUIT_END.ended : RECRUIT_END.closed
  const vars = { gen: st.generation, handle, end: endText(st) }
  const body: string[] = [...text.body]
  if (open && !st.deadline) body[0] = RECRUIT_END.open.noDeadline
  if (open && place !== 'form') body.length = 1
  return { title: text.title.map((t) => fill(t, vars)), body: body.map((t) => fill(t, vars)) }
}

/** 모집 상태에 맞춘 질문과 답 (일정이 정해지면 '모집은 언제 하나요?'가, 모집 중이면 지원 방법까지 바뀐다) */
export function recruitFaqs(faqs: readonly Faq[], st: RecruitStatus, place: FormPlace): Faq[] {
  const open = st.state === 'open'
  const when = st.state === 'ended' ? RECRUIT_FAQ.when.ended : st.state !== 'unscheduled' && st.deadline ? RECRUIT_FAQ.when[st.state] : null
  const answer: Partial<Record<string, string>> = {
    ...(when ? { 'when-recruit': fill(when, { gen: st.generation, long: longSpan(st) }) } : {}),
    ...(open ? { who: RECRUIT_FAQ.open.who } : {}),
    ...(open && place !== 'none' ? { 'how-to-apply': place === 'form' ? RECRUIT_FAQ.open['how-to-apply'] : RECRUIT_FAQ.open.outside } : {}),
  }
  const out = faqs.map((f) => (answer[f.id] ? { ...f, a: answer[f.id]! } : f))
  if (!open || place !== 'form') return out
  const i = out.findIndex((f) => f.id === 'how-to-apply')
  return [...out.slice(0, i + 1), RECRUIT_FAQ.review, ...out.slice(i + 1)]
}
