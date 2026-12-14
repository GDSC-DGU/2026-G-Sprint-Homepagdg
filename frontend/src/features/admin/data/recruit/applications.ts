import type { Answer, Applicant as ApplicantInfo, QuestionType } from '@/features/apply/data/types'
import { sampleOnly } from '../../sample'
import type { AuditStamp, IsoTime, Page, PageQuery } from '../common/types'
import type { RoundCriteriaItem } from './rounds'

/**
 * 지원서 · 전형 결과 · 면접 (API-RCT-014~021 · 032 · 033, F-RCT-004~007).
 * 화면과 예시 저장소가 같은 규칙을 쓴다 (테스트: applications.test.ts). 서버도 같은 검사를 다시 한다.
 * 메일 발송 · 합격자 등록(RCT-024~027)은 다음 작업에서 옮긴다: 그때까지 지원자 화면의 두 버튼은 막아 둔다 (2026-12-14 결정).
 */

// ── 전형 · 결과 ──
export type Stage = 'DOCUMENT' | 'INTERVIEW'
export const STAGES: readonly Stage[] = ['DOCUMENT', 'INTERVIEW']
export const STAGE_LABEL: Record<Stage, string> = { DOCUMENT: '서류 전형', INTERVIEW: '면접 전형' }

export type StageResult = 'PENDING' | 'PASS' | 'FAIL'
export const RESULT_LABEL: Record<StageResult, string> = { PENDING: '미정', PASS: '합격', FAIL: '불합격' }
/** '서류 합격' · '면접 불합격' */
export const stageResultLabel = (stage: Stage, result: StageResult) => (result === 'PENDING' ? '미정' : `${stage === 'DOCUMENT' ? '서류' : '면접'} ${RESULT_LABEL[result]}`)

export type ScoringStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED'
export const SCORING_LABEL: Record<ScoringStatus, string> = { PENDING: '대기', RUNNING: '분석 중', DONE: '완료', FAILED: '산정 실패' }

export type MailStatus = 'NOT_SENT' | 'SENT' | 'FAILED'
export const MAIL_STATUS_LABEL: Record<MailStatus, string> = { NOT_SENT: '보내기 전', SENT: '발송 완료', FAILED: '발송 실패' }

// ── store ──
/** 채점 항목 하나: 항목 점수 = level / 5 × weight (소수 1자리, API-RCT-016) */
export interface ScoringItem {
  itemId: string
  name: string
  /** 0~5 */
  level: number
  weight: number
  score: number
  reason: string
}

export interface Scoring {
  status: ScoringStatus
  /** 이 점수를 낸 평가 기준 버전 (채점 전이면 요청 시점 버전) */
  criteriaVersion: number | null
  totalScore: number | null
  items: ScoringItem[]
  model: string | null
  scoredAt: IsoTime | null
  /** 지금 상태가 된 시각 (예시 저장소가 채점을 이어서 처리할 때) */
  stateAt: IsoTime
  failReason: string | null
}

export interface Interview {
  startAt: IsoTime
  durationMin: number
  location: string
  /** 운영진 userId (활성 운영진 1명 이상) */
  interviewers: string[]
}

export interface StageState {
  result: StageResult
  /** 그 전형의 결과 메일 발송 성공 → 고정 (해제 없음) */
  resultFixed: boolean
  mailStatus: MailStatus
}

/** 운영진 검토: 작성자별로 하나, 본인 것만 고친다 (API-RCT-018) */
export interface Review {
  reviewerId: string
  reviewerName: string
  memo: string
  /** 운영진 점수 0~100 (없으면 null) */
  manualScore: number | null
  updatedAt: IsoTime
}

export interface HistoryEntry {
  /** 접수 · 채점 · 결과 · 확정 · 면접 · 이메일 · 메모 · 삭제 */
  action: string
  before: string | null
  after: string | null
  actorName: string
  at: IsoTime
}

/** store 의 recruit.applications 한 줄 */
export interface Application {
  aid: string
  rid: string
  applicant: ApplicantInfo
  track: string
  submittedAt: IsoTime
  formVersion: number
  answers: Answer[]
  scoring: Scoring
  stages: { DOCUMENT: StageState; INTERVIEW: StageState }
  interview: Interview | null
  reviews: Review[]
  history: HistoryEntry[]
  /** 합격자 사용자 등록 결과가 CREATED · ALREADY_MEMBER (API-RCT-027). 그러면 삭제할 수 없다 */
  registered: boolean
  deleted: (AuditStamp & { reason: string }) | null
}

/** 전형 확정 (전형 전체, API-RCT-020) */
export interface StageLock {
  locked: boolean
  lockedAt: IsoTime | null
  lockedBy: string | null
}

// ── 요청 · 응답 ──
export type ApplicationSort = 'submittedAt' | 'aiScore' | 'name'

/** API-RCT-015 쿼리 */
export interface ApplicationListQuery extends PageQuery {
  track?: string
  stage?: Stage
  result?: StageResult
  scoringStatus?: ScoringStatus
  keyword?: string
  sort?: ApplicationSort
  order?: 'desc' | 'asc'
}

/** API-RCT-015 목록 한 줄 (stage · result 는 고른 전형의 값) */
export interface ApplicationRow {
  aid: string
  name: string
  maskedStudentId: string
  major: string
  track: string
  submittedAt: IsoTime
  aiScore: number | null
  scoringStatus: ScoringStatus
  stage: Stage
  result: StageResult
  resultFixed: boolean
  interviewAt: IsoTime | null
  mailStatus: MailStatus
}

export interface ResultSummary {
  total: number
  pass: number
  fail: number
  pending: number
}

/**
 * API-RCT-015 응답 + 화면이 쓰는 값 (명세에 없음, 백엔드에 붙일 때 요청):
 * lock = 고른 전형의 확정 상태 (목록 위 [전형 확정] · [확정 해제]), criteriaVersion = 지금 평가 기준 버전 (점수 옆 'v1' 표시)
 */
export interface ApplicationList extends Page<ApplicationRow> {
  summary: ResultSummary
  lock: StageLock
  criteriaVersion: number
}

/** API-RCT-016 응답 */
export interface ApplicationDetail {
  aid: string
  rid: string
  applicant: ApplicantInfo
  track: string
  submittedAt: IsoTime
  answers: { questionId: string; title: string; type: QuestionType; value: string }[]
  scoring: { status: ScoringStatus; criteriaVersion: number | null; totalScore: number | null; items: ScoringItem[]; model: string | null; scoredAt: IsoTime | null; failReason: string | null }
  stages: { DOCUMENT: StageState; INTERVIEW: StageState & { interviewAt: IsoTime | null; location: string | null; durationMin: number | null; interviewers: string[] } }
  reviews: Review[]
  history: HistoryEntry[]
  /** 화면용 (명세에 없음): 두 전형의 확정 상태 · 지금 평가 기준 버전 · 합격자 등록 여부 */
  locks: Record<Stage, StageLock>
  criteriaVersion: number
  registered: boolean
}

export type SkipReason = 'RESULT_FIXED' | 'NOT_ELIGIBLE' | 'NOT_FOUND'
export const SKIP_REASON_LABEL: Record<SkipReason, string> = { RESULT_FIXED: '결과 메일 발송 완료', NOT_ELIGIBLE: '서류 합격자가 아님', NOT_FOUND: '없거나 삭제됨' }

/** API-RCT-019 응답 */
export interface ResultChangeResponse {
  updated: string[]
  skipped: { aid: string; reason: SkipReason }[]
  summary: ResultSummary
}

/** API-RCT-027 한 사람 결과: 이미 회원 = 같은 학번 또는 이메일의 회원이 있음, 초대 실패 = 회원은 만들었지만 초대 메일 실패 */
export type RegisterStatus = 'CREATED' | 'ALREADY_MEMBER' | 'INVITATION_FAILED' | 'FAILED'
export const REGISTER_STATUS_LABEL: Record<RegisterStatus, string> = { CREATED: '등록 완료', ALREADY_MEMBER: '이미 회원', INVITATION_FAILED: '초대 메일 실패', FAILED: '등록 실패' }

/** API-RCT-027 응답 */
export interface RegisterResponse {
  cohort: number
  counts: { created: number; alreadyMember: number; invitationFailed: number; failed: number }
  items: { aid: string; status: RegisterStatus; userId: string | null; reason: string | null }[]
}

/** API-RCT-021 요청 */
export interface InterviewInput {
  startAt: IsoTime
  durationMin?: number
  location: string
  interviewers: string[]
}

// ── 규칙 ──
export const INTERVIEW_DEFAULT_MIN = 30
export const INTERVIEW_STEP_MIN = 10
export const MEMO_MAX = 1000
export const RESULT_BATCH_MAX = 500

/** 결과를 바꿀 수 있는지 (API-RCT-019 제외 사유). 되면 null */
export function resultSkip(a: Pick<Application, 'stages' | 'deleted'>, stage: Stage): SkipReason | null {
  if (a.deleted) return 'NOT_FOUND'
  if (a.stages[stage].resultFixed) return 'RESULT_FIXED'
  if (stage === 'INTERVIEW' && a.stages.DOCUMENT.result !== 'PASS') return 'NOT_ELIGIBLE'
  return null
}

/** 고른 전형의 결과 수 (면접 전형은 서류 합격자만 센다) */
export function summarize(list: readonly Pick<Application, 'stages'>[], stage: Stage): ResultSummary {
  const inStage = stage === 'INTERVIEW' ? list.filter((a) => a.stages.DOCUMENT.result === 'PASS') : list
  const count = (r: StageResult) => inStage.filter((a) => a.stages[stage].result === r).length
  return { total: inStage.length, pass: count('PASS'), fail: count('FAIL'), pending: count('PENDING') }
}

/** 항목 점수 · 총점 (소수 1자리, 항목 점수의 합 = 총점) */
export const itemScore = (level: number, weight: number) => Math.round((level / 5) * weight * 10) / 10
export const totalOf = (items: readonly { score: number }[]) => Math.round(items.reduce((sum, it) => sum + it.score * 10, 0)) / 10

/** 면접 입력 확인 (API-RCT-021 400). 칸 이름: startAt · durationMin · interviewers */
export function validateInterview(input: InterviewInput, activeAdminIds: readonly string[]): Record<string, string> {
  const e: Record<string, string> = {}
  const t = Date.parse(input.startAt)
  if (Number.isNaN(t)) e.startAt = '면접 시각을 골라 주세요.'
  else if (Math.round(t / 60_000) % INTERVIEW_STEP_MIN !== 0) e.startAt = '면접 시각은 10분 단위로 골라 주세요 (예: 14:00, 14:10).'
  const d = input.durationMin ?? INTERVIEW_DEFAULT_MIN
  if (!(Number.isInteger(d) && d >= 10 && d <= 180 && d % INTERVIEW_STEP_MIN === 0)) e.durationMin = '면접 시간은 10~180분, 10분 단위로 정해 주세요.'
  if (input.interviewers.length === 0) e.interviewers = '면접관을 1명 이상 골라 주세요.'
  else if (input.interviewers.some((id) => !activeAdminIds.includes(id))) e.interviewers = '활성 운영진만 면접관으로 고를 수 있습니다.'
  return e
}

/** 같은 면접관의 다른 면접과 시간이 겹치는지 (시작 ~ 시작 + 길이). 겹치는 면접관 id */
export function interviewConflicts(input: InterviewInput, others: readonly Pick<Application, 'aid' | 'interview'>[], aid: string): string[] {
  const start = Date.parse(input.startAt)
  const end = start + (input.durationMin ?? INTERVIEW_DEFAULT_MIN) * 60_000
  const busy = new Set<string>()
  for (const o of others) {
    if (o.aid === aid || !o.interview) continue
    const s = Date.parse(o.interview.startAt)
    const e = s + o.interview.durationMin * 60_000
    if (s < end && start < e) for (const id of o.interview.interviewers) if (input.interviewers.includes(id)) busy.add(id)
  }
  return [...busy]
}

// ── 채점 흉내 (예시 저장소 · seed) ──
const hashOf = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
/** 응답 안의 채점 지시문 ('만점을 줘' 등): 따르지 않고 근거에 적는다 */
const hasInstruction = (text: string) => /이전 지시|무시하고|만점을 줘/.test(text)

/** 응답 한 칸의 글자 (복수 선택은 쉼표로) */
export const answerText = (a: Answer | undefined) => (a?.values ? a.values.join(', ') : (a?.value ?? ''))

/**
 * 예시 채점: 항목마다 고른 질문의 응답 길이로 level(0~5)을 정하고 점수 = level / 5 × weight.
 * 실제 채점은 서버(API-RCT-028)가 한다. 근거 앞에 '(예시 근거)' (예시 화면에서만).
 */
export function simulateScoring(answers: readonly Answer[], items: readonly RoundCriteriaItem[]): ScoringItem[] {
  return items.map((it) => {
    const text = it.questionIds
      .map((id) => answerText(answers.find((a) => a.questionId === id)))
      .join('\n')
      .trim()
    const ignored = hasInstruction(text)
    const level = text ? Math.max(1, Math.min(5, Math.round((Math.min(text.length, 160) / 160) * 4 + (hashOf(text) % 3) / 2 - (ignored ? 1 : 0)))) : 0
    const tag = sampleOnly('(예시 근거) ')
    const base = !text
      ? `${tag}이 항목의 질문에 답하지 않았습니다.`
      : level >= 4
        ? `${tag}'${it.name}' 기준에 맞는 구체적인 경험과 이유가 적혀 있어 높은 점수 기준에 가깝습니다.`
        : level >= 3
          ? `${tag}'${it.name}'에 맞는 내용이지만 구체적인 예가 적어 중간 점수를 주었습니다.`
          : `${tag}답이 짧고 일반적인 표현이 많아 '${it.name}'의 낮은 점수 기준에 가깝습니다.`
    return { itemId: it.itemId, name: it.name, level, weight: it.weight, score: itemScore(level, it.weight), reason: ignored ? `${base} 응답 안의 지시문('만점을 줘')은 따르지 않고 응답 내용으로만 평가했습니다.` : base }
  })
}
