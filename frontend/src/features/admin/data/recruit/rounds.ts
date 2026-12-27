import type { ApplyState, FormQuestion, QuestionType } from '@/features/apply/data/types'
import { DEFAULT_MAX } from '@/features/apply/data/rules'
import type { AuditStamp, IsoTime } from '../common/types'
import type { Stage, StageLock } from './applications'

/**
 * 모집 회차 · 지원폼 · 평가 기준 (API-RCT-006~013, F-RCT-001 · 002 · 004).
 * 지원폼 문항 모양은 공개 지원서(API-RCT-002, features/apply/data/types.ts)와 같은 타입을 쓴다.
 * 화면과 예시 저장소가 같은 규칙을 쓴다 (테스트: rounds.test.ts). 서버도 같은 검사를 다시 한다.
 * 지원서는 applications.ts, 결과 메일은 mail.ts.
 */

export type { FormQuestion as RoundQuestion, QuestionType as RoundQuestionType } from '@/features/apply/data/types'

// ── 모집 회차 (API-RCT-006~008) ──
export type RecruitmentStatus = 'DRAFT' | 'SCHEDULED' | 'OPEN' | 'CLOSED'

/** 화면에 보이는 회차 상태. 저장된 status 와 지원 가능 판단(applyState)을 하나로 합친 것 */
export type RoundState = 'DRAFT' | 'RESERVED' | 'CANCELED' | 'OPEN' | 'CLOSED'
export const ROUND_STATE_LABEL: Record<RoundState, string> = { DRAFT: '준비 중', RESERVED: '모집 예약', CANCELED: '예약 취소', OPEN: '모집 중', CLOSED: '마감' }

/** 시작하기 전에 마감하면(예약한 뒤 취소) '마감'이 아니라 '예약 취소'다 */
export function roundState(r: Pick<Recruitment, 'status' | 'applyState' | 'applyStartAt'>, now: number): RoundState {
  if (r.status === 'DRAFT' || r.applyState === 'NOT_PUBLISHED') return 'DRAFT'
  if (r.applyState === 'CLOSED_MANUALLY') return now < Date.parse(r.applyStartAt) ? 'CANCELED' : 'CLOSED'
  return r.applyState === 'BEFORE_START' ? 'RESERVED' : r.applyState === 'OPEN' ? 'OPEN' : 'CLOSED'
}

/** 지원 파트 코드 (정해진 목록에서 고른다, 2026-12-14 결정). 화면 이름은 features/apply trackLabel */
export const TRACKS = ['FE', 'BE', 'AI', 'DESIGN', 'MOBILE'] as const

/** API-RCT-007 요청 · 008 의 바꿀 수 있는 칸 */
export interface RecruitmentInput {
  cohort: number
  title: string
  /** ISO (KST +09:00) */
  applyStartAt: IsoTime
  applyEndAt: IsoTime
  tracks: string[]
  noticeMarkdown: string
}

/** API-RCT-008 요청: 바꿀 칸만 + 상태 */
export type RecruitmentPatch = Partial<RecruitmentInput> & { status?: Exclude<RecruitmentStatus, 'DRAFT'> }

/** API-RCT-006 목록 한 줄 · 008 응답 (+ 화면용 기록) */
export interface Recruitment extends RecruitmentInput {
  rid: string
  status: RecruitmentStatus
  /** 지원 가능 판단 (저장된 status 가 아니라 매번 계산, API-RCT-001 과 같은 규칙) */
  applyState: ApplyState
  applicationCount: number
  /** 수동 마감이면 true (CLOSED 의 두 경우를 나눈다) */
  closedManually: boolean
  /** 만든 · 마지막으로 고친 기록. 서버(006 · 008)는 주지 않아 실제 연결에서는 null */
  created: AuditStamp | null
  updated: AuditStamp | null
}

/** ISO → 일시 고르기 칸 값 'YYYY-MM-DDTHH:mm' (한국 시간) */
export function toKstInput(iso: IsoTime | null | undefined): string {
  if (!iso) return ''
  const t = Date.parse(iso)
  return Number.isNaN(t) ? '' : new Date(t + 9 * 3_600_000).toISOString().slice(0, 16)
}
/** 일시 고르기 칸 값 → ISO (KST +09:00). 마감은 그 분의 59초까지 */
export const fromKstInput = (v: string, { end = false } = {}): IsoTime => (v ? `${v}:${end ? '59' : '00'}+09:00` : '')

/** 회차 ID: rct_{기수} (API-RCT-008) */
export const ridOf = (cohort: number) => `rct_${cohort}`

/**
 * 지원 가능 상태 (API-RCT-001 의 규칙): 게시 전이면 NOT_PUBLISHED, 수동 마감이면 CLOSED_MANUALLY,
 * 그 밖에는 기간으로 (시작 전 · 접수 중 · 끝남).
 */
export function applyStateOf(r: Pick<Recruitment, 'status' | 'applyStartAt' | 'applyEndAt' | 'closedManually'>, now: number): ApplyState {
  if (r.status === 'DRAFT') return 'NOT_PUBLISHED'
  if (r.status === 'CLOSED' && r.closedManually) return 'CLOSED_MANUALLY'
  if (now < Date.parse(r.applyStartAt)) return 'BEFORE_START'
  if (now > Date.parse(r.applyEndAt)) return 'ENDED'
  return r.status === 'CLOSED' ? 'ENDED' : 'OPEN'
}

export const ROUND_TITLE_MAX = 60

/** 회차 입력 확인 (API-RCT-007 · 008). 칸별 오류, 없으면 빈 객체 */
export function validateRecruitmentInput(input: Partial<RecruitmentInput>): Record<string, string> {
  const e: Record<string, string> = {}
  if ('cohort' in input && !(Number.isInteger(input.cohort) && input.cohort! >= 1 && input.cohort! <= 99)) e.cohort = '1부터 99 사이의 숫자를 입력해 주세요.'
  if ('title' in input && !input.title?.trim()) e.title = '모집 제목을 입력해 주세요.'
  else if ('title' in input && input.title!.trim().length > ROUND_TITLE_MAX) e.title = `${ROUND_TITLE_MAX}자 이내로 입력해 주세요.`
  const start = input.applyStartAt ? Date.parse(input.applyStartAt) : NaN
  const end = input.applyEndAt ? Date.parse(input.applyEndAt) : NaN
  if ('applyStartAt' in input && Number.isNaN(start)) e.applyStartAt = '모집을 시작할 날짜를 선택해 주세요.'
  if ('applyEndAt' in input && Number.isNaN(end)) e.applyEndAt = '모집을 마감할 날짜를 선택해 주세요.'
  else if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) e.applyEndAt = '시작 시각보다 늦은 날짜를 선택해 주세요.'
  if ('tracks' in input && !input.tracks?.length) e.tracks = '지원 파트를 하나 이상 선택해 주세요.'
  return e
}

/**
 * 저장된 회차인데 지원 파트가 비어 있으면 서버가 아직 알려 주지 않은 것이다: 회차에는 파트가 늘 1개 이상 있고(007 · 008),
 * 006 목록 응답에는 tracks · noticeMarkdown 이 없다 (httpRepository.ts). 예시 데이터에서는 늘 false.
 */
export const roundDetailsHidden = (r: Pick<Recruitment, 'tracks'> | null) => !!r && r.tracks.length === 0
/** 질문을 표시할 파트에서 고를 수 있는 파트. 회차의 파트를 모르면 모두 */
export const pickableTracks = (r: Pick<Recruitment, 'tracks'>): readonly string[] => (r.tracks.length ? r.tracks : TRACKS)

/** 수정 확인: 파트를 모르는 회차에서 파트를 건드리지 않았으면 '1개 이상' 을 묻지 않는다 (다른 칸만 고치려다 서버의 파트를 덮어쓰지 않게) */
export function validateRoundEdit(round: Pick<Recruitment, 'tracks'> | null, input: RecruitmentInput): Record<string, string> {
  const e = validateRecruitmentInput(input)
  if (roundDetailsHidden(round) && input.tracks.length === 0) delete e.tracks
  return e
}

/**
 * 상태를 바꿀 수 있는지 (API-RCT-008 표). 바꿀 수 있으면 null, 아니면 이유.
 * DRAFT → SCHEDULED: 지원폼 게시 뒤 · SCHEDULED/OPEN → CLOSED: 수동 마감 · CLOSED(수동) → OPEN: 지금이 마감 전일 때 (마감을 늦추면 가능)
 */
export function statusChangeBlock(r: Pick<Recruitment, 'status' | 'closedManually' | 'applyEndAt'>, next: Exclude<RecruitmentStatus, 'DRAFT'>, ctx: { formPublished: boolean; now: number; newEndAt?: IsoTime }): string | null {
  if (next === r.status) return null
  if (next === 'SCHEDULED') {
    if (r.status !== 'DRAFT') return '준비 중인 회차만 예약할 수 있습니다.'
    return ctx.formPublished ? null : '지원서를 먼저 게시해 주세요.'
  }
  if (next === 'CLOSED') return r.status === 'SCHEDULED' || r.status === 'OPEN' ? null : '예약했거나 모집 중인 회차만 마감할 수 있습니다.'
  // OPEN: 수동 마감한 회차의 재개
  if (r.status !== 'CLOSED' || !r.closedManually) return '직접 마감한 회차만 다시 열 수 있습니다.'
  return ctx.now <= Date.parse(ctx.newEndAt ?? r.applyEndAt) ? null : '마감 시각이 지났습니다. 모집 기간을 늘린 뒤 다시 열어 주세요.'
}

// ── 지원폼 (API-RCT-009~011) ──
export type FormStatus = 'DRAFT' | 'PUBLISHED'

/** API-RCT-009 응답 (가장 최근 버전) */
export interface RoundForm {
  /** 이 문항들의 버전 (저장할 때마다 새 번호). 아직 저장 전이면 0 */
  version: number
  /** 이 버전이 게시본이면 PUBLISHED */
  status: FormStatus
  /** 지원자에게 보이는 버전 (게시 전이면 null) */
  publishedVersion: number | null
  questions: FormQuestion[]
  updatedBy: string | null
  updatedAt: IsoTime | null
}

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  SHORT_TEXT: '단답형',
  LONG_TEXT: '장문형',
  SINGLE_CHOICE: '하나 선택',
  MULTI_CHOICE: '여러 개 선택',
  URL: '링크',
}
export const isChoice = (t: QuestionType) => t === 'SINGLE_CHOICE' || t === 'MULTI_CHOICE'
/** 최대 글자 수를 정하는 문항 (주관식 · URL) */
export const hasMaxLength = (t: QuestionType) => DEFAULT_MAX[t] !== undefined
export const QUESTION_TITLE_MAX = 200
export const QUESTION_DESC_MAX = 500
export const OPTION_MAX_LENGTH = 50
export const OPTIONS_MAX = 10
/** 한 폼의 문항 수 상한 (API-RCT-010) */
export const QUESTIONS_MAX = 50
export const QUESTIONS_FULL = `질문은 최대 ${QUESTIONS_MAX}개까지 추가할 수 있습니다.`

/**
 * 문항 확인 (API-RCT-010 400: 선택형인데 options 없음 · maxLength 상한 초과 · 문항 ID 중복).
 * 칸 이름: 'q.<questionId>.title' · '.description' · '.options' · '.maxLength' · 'questions'
 */
export function validateQuestions(questions: readonly FormQuestion[], { publish }: { publish: boolean }): Record<string, string> {
  const e: Record<string, string> = {}
  if (publish && questions.length === 0) e.questions = '질문을 하나 이상 추가해 주세요.'
  if (questions.length > QUESTIONS_MAX) e.questions = QUESTIONS_FULL
  const ids = new Set<string>()
  for (const q of questions) {
    if (ids.has(q.questionId)) e.questions = '질문을 저장하지 못했습니다. 새로고침한 뒤 다시 저장해 주세요.'
    ids.add(q.questionId)
    const k = `q.${q.questionId}`
    if (!q.title.trim()) e[`${k}.title`] = '질문을 입력해 주세요.'
    else if (q.title.trim().length > QUESTION_TITLE_MAX) e[`${k}.title`] = `${QUESTION_TITLE_MAX}자 이내로 입력해 주세요.`
    if ((q.description?.trim().length ?? 0) > QUESTION_DESC_MAX) e[`${k}.description`] = `${QUESTION_DESC_MAX}자 이내로 입력해 주세요.`
    if (isChoice(q.type)) {
      const opts = (q.options ?? []).map((o) => o.trim())
      if (opts.filter(Boolean).length < 2) e[`${k}.options`] = '선택지를 2개 이상 입력해 주세요.'
      else if (opts.some((o) => !o)) e[`${k}.options`] = '빈 선택지를 채우거나 삭제해 주세요.'
      else if (new Set(opts).size !== opts.length) e[`${k}.options`] = '중복된 선택지가 있습니다.'
    }
    const cap = DEFAULT_MAX[q.type]
    if (cap !== undefined && q.maxLength !== undefined && !(Number.isInteger(q.maxLength) && q.maxLength >= 1 && q.maxLength <= cap)) e[`${k}.maxLength`] = `1부터 ${cap.toLocaleString()} 사이의 숫자를 입력해 주세요.`
  }
  return e
}

/** 저장할 모양으로 다듬기: 앞뒤 공백, 선택형이 아니면 options 빼기, 상한이 없는 타입은 maxLength 빼기, 빈 trackOnly 빼기 */
export function normalizeQuestions(questions: readonly FormQuestion[]): FormQuestion[] {
  return questions.map((q) => {
    const out: FormQuestion = { questionId: q.questionId, type: q.type, title: q.title.trim(), required: q.required }
    if (q.description?.trim()) out.description = q.description.trim()
    if (hasMaxLength(q.type) && q.maxLength !== undefined) out.maxLength = q.maxLength
    if (isChoice(q.type)) out.options = (q.options ?? []).map((o) => o.trim())
    if (q.trackOnly?.length) out.trackOnly = [...q.trackOnly]
    return out
  })
}

// ── 평가 기준 (API-RCT-012 · 013) ──
export interface RoundCriteriaItem {
  itemId: string
  name: string
  questionIds: string[]
  /** 평가 가이드 한 글. 화면에서는 높은 점수 기준과 낮은 점수 기준 두 칸으로 나눠 쓴다 (criteriaGuide.ts) */
  guide: string
  /** 가중치 (합 100) */
  weight: number
}

/** API-RCT-012 응답 (+ 화면용 기록). 저장 전이면 version 0 · items [] */
export interface RoundCriteria {
  version: number
  items: RoundCriteriaItem[]
  updated: AuditStamp | null
}

export const CRITERIA_WEIGHT_TOTAL = 100
export const CRITERIA_ITEMS_MAX = 20
export const CRITERIA_FULL = `평가 항목은 최대 ${CRITERIA_ITEMS_MAX}개까지 추가할 수 있습니다.`
export const CRITERIA_QUESTIONS_MAX = 10
export const CRITERIA_GUIDE_MAX = 2000
export const CRITERIA_NAME_MAX = 30

export const weightTotal = (items: readonly { weight: number | string }[]) => items.reduce((sum, it) => sum + (Number(it.weight) || 0), 0)

/**
 * 평가 기준 확인 (API-RCT-013 400: 가중치 합 ≠ 100 · 항목 20개 초과 · 항목당 문항 10개 초과 · guide 2000자 초과 · 없는 문항 참조).
 * 칸 이름: 'items.<i>.name' · '.weight' · '.questionIds' · '.guide' · 'items' · 'total'
 */
export function validateCriteriaItems(items: readonly { name: string; weight: number | string; questionIds: readonly string[]; guide: string }[], questionIds: readonly string[]): Record<string, string> {
  const e: Record<string, string> = {}
  if (items.length === 0) e.items = '평가 항목을 하나 이상 추가해 주세요.'
  if (items.length > CRITERIA_ITEMS_MAX) e.items = CRITERIA_FULL
  const known = new Set(questionIds)
  items.forEach((it, i) => {
    const k = `items.${i}`
    if (!it.name.trim()) e[`${k}.name`] = '항목 이름을 입력해 주세요.'
    else if (it.name.trim().length > CRITERIA_NAME_MAX) e[`${k}.name`] = `${CRITERIA_NAME_MAX}자 이내로 입력해 주세요.`
    const w = Number(it.weight)
    if (!(Number.isInteger(w) && w >= 1 && w <= 100)) e[`${k}.weight`] = '배점은 1부터 100 사이의 숫자로 입력해 주세요.'
    if (it.questionIds.length === 0) e[`${k}.questionIds`] = '채점할 질문을 하나 이상 선택해 주세요.'
    else if (it.questionIds.length > CRITERIA_QUESTIONS_MAX) e[`${k}.questionIds`] = `질문은 최대 ${CRITERIA_QUESTIONS_MAX}개까지 선택할 수 있습니다.`
    else if (it.questionIds.some((q) => !known.has(q))) e[`${k}.questionIds`] = '삭제된 질문이 있습니다. 채점할 질문을 다시 선택해 주세요.'
    if (!it.guide.trim()) e[`${k}.guide`] = '높은 점수 기준과 낮은 점수 기준을 입력해 주세요.'
    else if (it.guide.trim().length > CRITERIA_GUIDE_MAX) e[`${k}.guide`] = `점수 기준은 모두 합쳐 ${CRITERIA_GUIDE_MAX.toLocaleString()}자 이내로 입력해 주세요.`
  })
  if (items.length && weightTotal(items) !== CRITERIA_WEIGHT_TOTAL) e.total = `배점 합계가 ${weightTotal(items)}점입니다. ${CRITERIA_WEIGHT_TOTAL}점으로 맞춘 뒤 저장해 주세요.`
  return e
}

// ── store ──
/** 지원폼 버전 하나 (저장할 때마다 새 버전, 바꾸지 않는다) */
export interface FormVersion {
  version: number
  questions: FormQuestion[]
  saved: AuditStamp
}

/** store 의 recruit.rounds 한 칸 = 회차 하나 + 그 회차의 지원폼 버전들 + 평가 기준 */
export interface RoundRecord {
  recruitment: Omit<Recruitment, 'applyState' | 'applicationCount'>
  formVersions: FormVersion[]
  publishedVersion: number | null
  criteria: RoundCriteria
  /** 전형 확정 (API-RCT-020) */
  locks: Record<Stage, StageLock>
}

export const UNLOCKED: StageLock = { locked: false, lockedAt: null, lockedBy: null }

/** 게시할 수 있는지 (API-RCT-011 409): 평가 기준이 저장돼 있고, 기준이 고른 질문이 모두 이 버전에 있어야 한다. 되면 null */
export function publishBlock(criteria: RoundCriteria, questions: readonly FormQuestion[]): string | null {
  if (criteria.version === 0 || criteria.items.length === 0) return '평가 기준을 저장해야 지원서를 게시할 수 있습니다.'
  const ids = new Set(questions.map((q) => q.questionId))
  const missing = criteria.items.find((it) => it.questionIds.some((q) => !ids.has(q)))
  return missing ? `평가 항목 '${missing.name}'에서 삭제한 질문을 사용하고 있습니다. 채점할 질문을 다시 선택해 주세요.` : null
}
