import { APPLY_FORM_LIVE } from '@/config/site'
import type { RecruitStatus } from '@/content/recruitingStatus'
import { dayValue } from '@/lib/date'
import type { FormPlace } from './status'

/**
 * 개발 화면(config/site.ts DEV_SWITCH: npm run dev · Vercel PR 미리보기)에서 '개발' 상자(DevSwitch)로 바꿔 보는 ?preview= 값과,
 * 지원서를 어디서 받는지(formPlace). recruits.test.ts · apply.test.ts 에 테스트.
 */
export type Preview = 'open' | 'closed' | null

/** 지원서 화면이 읽는 값: 모집 중 · 모집 기간 아님 둘뿐 */
export const readPreview = (v: string | null, allowed: boolean): Preview => (allowed && (v === 'open' || v === 'closed') ? v : null)

/** 지원하기 화면에서 바꿔 볼 수 있는 모집 상태 (개발 화면 전용) */
export const SAMPLE_STATES = ['closed', 'soon', 'open', 'last', 'ended'] as const
export type SampleState = (typeof SAMPLE_STATES)[number]

export const readSample = (v: string | null, allowed: boolean): SampleState | null => (allowed ? (SAMPLE_STATES.find((s) => s === v) ?? null) : null)

/** 예시 날짜: 오늘을 기준으로 며칠 앞뒤인지 (여는 날, 마감하는 날) */
const SAMPLE_DAYS: Record<Exclude<SampleState, 'closed'>, readonly [number, number]> = { soon: [7, 20], open: [-4, 9], last: [-13, 0], ended: [-14, -1] }

/** 개발 화면의 예시 모집 상태. 실제 일정이 아니다 */
export function sampleStatus(st: RecruitStatus, sample: SampleState, today: string): RecruitStatus {
  const { generation, channelUrl, lastWindow, lastGeneration } = st
  const base = { generation, channelUrl, lastWindow, lastGeneration }
  if (sample === 'closed') return { ...base, state: 'unscheduled' }
  const day = (n: number) => new Date(dayValue(today) + n * 86_400_000).toISOString().slice(0, 10)
  const [from, to] = SAMPLE_DAYS[sample]
  const dates = { opensAt: day(from), deadline: day(to), deadlineTime: '23:59' }
  if (sample === 'soon') return { ...base, ...dates, state: 'soon', daysLeft: from }
  if (sample === 'ended') return { ...base, ...dates, state: 'ended' }
  return { ...base, ...dates, state: 'open', daysLeft: to }
}

/** 지원서를 어디서 받는지. 바깥 주소(applyUrl)를 적었으면 그쪽이 먼저다 (applyTarget 과 같은 규칙). 예시 화면은 사이트 안 지원서로 본다 */
export function formPlace(st: Pick<RecruitStatus, 'state' | 'applyUrl'>, sample: boolean, live: boolean = APPLY_FORM_LIVE): FormPlace {
  if (sample) return 'form'
  return st.applyUrl ? 'outside' : live ? 'form' : 'none'
}
