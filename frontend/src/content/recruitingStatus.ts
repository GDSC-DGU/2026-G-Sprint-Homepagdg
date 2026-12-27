import { daysUntil, dayValue, isYmd, kstToday } from '@/lib/date'
import recruitingJson from './recruiting.json'
import { APPLY_FORM_LIVE } from '@/config/site'

/**
 * 모집 상태를 날짜로 계산한다 (손으로 status 를 바꾸지 않아도 되게). recruitingStatus.test.ts 에 테스트.
 * recruiting.json 의 current 에 opensAt · deadline · applyUrl 을 적으면 홈 · 머리말 · 지원 안내가 함께 바뀐다 (docs/CONTENT.md).
 *
 *  - unscheduled: 일정 미정 (opensAt · deadline 모두 없음)
 *  - soon: 공지됐고 아직 열리기 전 (오늘 < opensAt)
 *  - open: 모집 중 (opensAt ≤ 오늘 ≤ deadline. 마감일 당일까지 모집 중)
 *  - ended: 마감 (오늘 > deadline)
 *
 * 날짜가 틀린 모양이면(2026-13-01, deadline < opensAt) 그 칸은 없는 것으로 본다. content 테스트가 recruitingProblems 로 잡는다.
 * opensAt 없이 deadline 만 있으면 '이미 열려 있고 그날 마감' 으로 본다.
 *
 * 사이트 안 지원서가 실제로 지원을 받으면(VITE_APPLY_FORM=live) 위 날짜 대신 서버의 현재 모집(API-RCT-001)을 따른다:
 * serverRecruitStatus · hooks/useRecruitStatus.ts. 화면은 useRecruitStatus 로 읽는다.
 */
export type RecruitState = 'unscheduled' | 'soon' | 'open' | 'ended'

export interface RecruitStatus {
  state: RecruitState
  /** 모집하는 기수 (5) */
  generation: number
  /** 'YYYY-MM-DD' (맞는 모양일 때만) */
  opensAt?: string
  deadline?: string
  /** 마감 시각 '23:59'. 서버가 알려 줄 때만 (recruiting.json 은 날짜만 적는다) */
  deadlineTime?: string
  /** 지원서 주소 (https). 모집 중일 때 주 버튼 */
  applyUrl?: string
  /** 소식 채널 (인스타그램) */
  channelUrl: string
  /** 관리자가 올린 모집 포스터 (https). 서버 모집에만 있다 */
  posterUrl?: string
  /** 남은 날: soon 이면 열리는 날까지, open 이면 마감일까지 (마감일 당일 0) */
  daysLeft?: number
  /** 지난 모집 시기 '2026.08~09' (가장 최근 기수 기록, OT 제외) */
  lastWindow?: string
  /** 지난 모집 기수 (4) */
  lastGeneration?: number
  /** 서버에 현재 모집을 묻는 중 (VITE_APPLY_FORM=live). 그동안 state 는 unscheduled 이고, 화면은 상태 문장을 아직 쓰지 않는다 */
  checking?: boolean
}

/**
 * recruiting.json 의 current. 비운 칸은 null (운영진이 칸 이름을 보고 채울 수 있게 JSON 에 null 로 둔다).
 * status · message 는 예전 필드 (아직 읽는 화면이 있어 남겨 둔다. 날짜 세 칸이 우선)
 */
export interface RecruitingCurrent {
  generation: number
  channel: string
  opensAt?: string | null
  deadline?: string | null
  applyUrl?: string | null
  status?: string
  message?: string
}

export interface RecruitingSource {
  current: RecruitingCurrent
  history: readonly { generation: number; steps: readonly { id: string; start: string; end?: string }[] }[]
}

/** 'YYYY-MM-DD' 이고 실제로 있는 날인지 (2026-02-30 은 아니다) */
const isRealDay = (s: unknown): s is string => typeof s === 'string' && isYmd(s) && new Date(dayValue(s)).toISOString().slice(0, 10) === s

const isHttps = (s: unknown): s is string => typeof s === 'string' && /^https:\/\/\S+$/.test(s)

/** current 에서 틀린 곳 (운영진용 문장). 비어 있어야 정상 */
export function recruitingProblems(cur: RecruitingCurrent): string[] {
  const out: string[] = []
  if (cur.opensAt != null && !isRealDay(cur.opensAt)) out.push(`opensAt '${cur.opensAt}' 는 YYYY-MM-DD 모양의 실제 날짜여야 합니다`)
  if (cur.deadline != null && !isRealDay(cur.deadline)) out.push(`deadline '${cur.deadline}' 는 YYYY-MM-DD 모양의 실제 날짜여야 합니다`)
  if (isRealDay(cur.opensAt) && isRealDay(cur.deadline) && cur.deadline < cur.opensAt) out.push('deadline 이 opensAt 보다 앞입니다')
  if (cur.applyUrl != null && !isHttps(cur.applyUrl)) out.push('applyUrl 은 https:// 로 시작하는 주소여야 합니다')
  if (!isHttps(cur.channel)) out.push('channel 은 https:// 로 시작하는 주소여야 합니다')
  return out
}

/** 가장 최근 기수의 모집 시기 (OT 제외): '2026.08~09' · 같은 달 '2026.08' · 해를 넘으면 '2026.12~2027.01' */
export function lastWindowOf(history: RecruitingSource['history']): { generation?: number; label?: string } {
  const last = [...history].sort((a, b) => b.generation - a.generation)[0]
  if (!last) return {}
  const steps = last.steps.filter((s) => s.id !== 'ot' && isRealDay(s.start))
  if (steps.length === 0) return { generation: last.generation }
  const start = steps.map((s) => s.start).sort()[0]
  const end = steps
    .map((s) => (isRealDay(s.end) ? s.end : s.start))
    .sort()
    .at(-1)!
  const [y1, m1] = start.split('-')
  const [y2, m2] = end.split('-')
  const label = y1 === y2 ? (m1 === m2 ? `${y1}.${m1}` : `${y1}.${m1}~${m2}`) : `${y1}.${m1}~${y2}.${m2}`
  return { generation: last.generation, label }
}

/**
 * 지금 모집 상태. today 는 'YYYY-MM-DD'(한국 날짜) 또는 Date (한국 날짜로 바꿔 본다).
 * data 는 테스트에서만 바꾼다.
 */
export function recruitStatus(today: Date | string = new Date(), data: RecruitingSource = recruitingJson as RecruitingSource): RecruitStatus {
  const cur = data.current
  const t = typeof today === 'string' ? today.slice(0, 10) : kstToday(today)
  const opensAt = isRealDay(cur.opensAt) ? cur.opensAt : undefined
  const rawDeadline = isRealDay(cur.deadline) ? cur.deadline : undefined
  const deadline = rawDeadline && (!opensAt || rawDeadline >= opensAt) ? rawDeadline : undefined
  const applyUrl = isHttps(cur.applyUrl) ? cur.applyUrl : undefined

  let state: RecruitState = 'unscheduled'
  let daysLeft: number | undefined
  if (opensAt && t < opensAt) {
    state = 'soon'
    daysLeft = daysUntil(opensAt, t)
  } else if (opensAt || deadline) {
    if (deadline && t > deadline) state = 'ended'
    else {
      state = 'open'
      if (deadline) daysLeft = daysUntil(deadline, t)
    }
  }

  const last = lastWindowOf(data.history)
  return {
    state,
    generation: cur.generation,
    opensAt,
    deadline,
    applyUrl,
    channelUrl: cur.channel,
    daysLeft,
    lastWindow: last.label,
    lastGeneration: last.generation,
  }
}

/** API-RCT-001 현재 모집 안내 중 모집 상태에 쓰는 칸 (features/apply/data/types.ts CurrentRecruitment 와 같은 이름) */
export interface ServerRecruitment {
  cohort: number
  /** NOT_PUBLISHED · BEFORE_START · OPEN · ENDED · CLOSED_MANUALLY */
  applyState: string
  /** ISO 8601 (KST +09:00) */
  applyStartAt?: string | null
  applyEndAt?: string | null
  /** 관리자가 올린 모집 포스터 */
  posterUrl?: string | null
}

/** '2027-03-02T00:00:00+09:00' → 한국 날짜 '2027-03-02'. 읽지 못하면 undefined */
function kstDayOf(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined
  const t = Date.parse(iso)
  return Number.isNaN(t) ? undefined : kstToday(new Date(t))
}

/** '2027-03-05T23:59:59+09:00' → 한국 시각 '23:59' */
function kstTimeOf(iso: string | null | undefined): string | undefined {
  const t = iso ? Date.parse(iso) : NaN
  return Number.isNaN(t) ? undefined : new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t))
}

/**
 * 서버가 정한 모집 상태 (VITE_APPLY_FORM=live). F-RCT-001 규칙 2: 지원 기간 판단은 서버 시각 기준 (기기 시각은 보지 않는다).
 *  - 상태는 서버의 applyState 그대로: BEFORE_START → soon · OPEN → open · ENDED → ended
 *    CLOSED_MANUALLY(운영진이 일찍 닫음) → ended. 마감일은 비운다 (정해 둔 마감일에 마쳤다고 쓰지 않게)
 *    NOT_PUBLISHED(지원폼 게시 전) · 모르는 값 → unscheduled (F-RCT-001 미정 1: 기간 외 문구를 그대로 씀)
 *  - cur 가 null(모집 회차 없음 · 서버에 닿지 못함)이어도 unscheduled
 *  - 기수는 서버의 cohort. 소식 채널 · 지난 모집 시기는 recruiting.json 그대로. 지원서는 사이트 안 지원서라 applyUrl 은 쓰지 않는다
 *  - 남은 날(D-n)은 보여 주기용이라 오늘(KST) 기준으로 센다. 기기 시각이 어긋나도 0 아래로 내려가지 않는다
 */
export function serverRecruitStatus(cur: ServerRecruitment | null, today: Date | string = new Date(), data: RecruitingSource = recruitingJson as RecruitingSource): RecruitStatus {
  const t = typeof today === 'string' ? today.slice(0, 10) : kstToday(today)
  const last = lastWindowOf(data.history)
  const base = {
    generation: typeof cur?.cohort === 'number' ? cur.cohort : data.current.generation,
    channelUrl: data.current.channel,
    lastWindow: last.label,
    lastGeneration: last.generation,
    ...(isHttps(cur?.posterUrl) ? { posterUrl: cur.posterUrl } : {}),
  }
  const opensAt = kstDayOf(cur?.applyStartAt)
  const deadline = kstDayOf(cur?.applyEndAt)
  const left = (ymd: string | undefined) => (ymd ? Math.max(0, daysUntil(ymd, t)) : undefined)
  switch (cur?.applyState) {
    case 'BEFORE_START':
      // 열리는 날을 모르면 '언제 열린다'고 말할 수 없다: 일정 미정으로
      return opensAt ? { ...base, state: 'soon', opensAt, deadline, daysLeft: left(opensAt) } : { ...base, state: 'unscheduled' }
    case 'OPEN':
      return { ...base, state: 'open', opensAt, deadline, deadlineTime: kstTimeOf(cur?.applyEndAt), daysLeft: left(deadline) }
    case 'ENDED':
      return { ...base, state: 'ended', opensAt, deadline }
    case 'CLOSED_MANUALLY':
      return { ...base, state: 'ended', opensAt }
    default:
      return { ...base, state: 'unscheduled' }
  }
}

/** 사이트 안 지원서 페이지 */
export const APPLY_PATH = '/recruits/apply'

/** '지원서 쓰기' 버튼이 갈 곳. external 이면 새 창 링크(<a>), 아니면 사이트 안 이동(<Link>) */
export interface ApplyTarget {
  href: string
  external: boolean
}

/**
 * '지원서 쓰기'가 어디로 가는지 (홈 · 머리말 · 지원 안내 · 페이지 끝 띠가 같이 쓴다). 모집 중이 아니면 null.
 *  1. recruiting.json 의 applyUrl(Google Forms 등)이 있으면 그 주소 (새 창)
 *  2. 없고 사이트 안 지원서가 실제로 지원을 받으면(config/site.ts APPLY_FORM_LIVE) /recruits/apply
 *  3. 둘 다 아니면 null: 버튼은 '{gen}기 소식 받기'로 남는다 (주소를 지어내지 않는다)
 * live 는 테스트에서만 바꾼다.
 */
export function applyTarget(st: Pick<RecruitStatus, 'state' | 'applyUrl'>, live: boolean = APPLY_FORM_LIVE): ApplyTarget | null {
  if (st.state !== 'open') return null
  if (st.applyUrl) return { href: st.applyUrl, external: true }
  if (live) return { href: APPLY_PATH, external: false }
  return null
}
