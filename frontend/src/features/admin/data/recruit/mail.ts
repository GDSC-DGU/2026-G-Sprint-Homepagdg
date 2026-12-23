import type { IsoTime } from '../common/types'
import type { Application, Stage, StageResult } from './applications'

/**
 * 결과 메일 (API-RCT-022~026 · 034, F-RCT-008 · 009).
 * 템플릿은 회차와 상관없이 4개 고정 (추가 · 삭제 없음). 저장하면 버전이 오르고, 발송 작업은 그때 버전을 고정한다.
 */

// ── 템플릿 ──
export type MailTemplateKey = 'DOC_PASS' | 'DOC_FAIL' | 'FINAL_PASS' | 'FINAL_FAIL'
export const MAIL_TEMPLATE_KEYS: readonly MailTemplateKey[] = ['DOC_PASS', 'DOC_FAIL', 'FINAL_PASS', 'FINAL_FAIL']
export const TEMPLATE_LABEL: Record<MailTemplateKey, string> = { DOC_PASS: '서류 합격', DOC_FAIL: '서류 불합격', FINAL_PASS: '최종 합격', FINAL_FAIL: '최종 불합격' }
/** 누가 받는지 (목록 설명) */
export const TEMPLATE_AUDIENCE: Record<MailTemplateKey, string> = {
  DOC_PASS: '서류에 합격한 지원자',
  DOC_FAIL: '서류에 합격하지 못한 지원자',
  FINAL_PASS: '면접에 합격하고 회원 등록을 마친 지원자',
  FINAL_FAIL: '면접에 합격하지 못한 지원자',
}

/** API-RCT-022 응답 한 개 */
export interface ResultMailTemplate {
  key: MailTemplateKey
  subject: string
  bodyMarkdown: string
  version: number
  updatedAt: IsoTime
}

export interface MailVariable {
  key: string
  label: string
}

/** 변수 키 · 이름 (API-RCT-022 variables, F-RCT-009 와 같음) */
export const MAIL_VARIABLES: readonly MailVariable[] = [
  { key: 'name', label: '이름' },
  { key: 'major', label: '학과' },
  { key: 'email', label: '이메일' },
  { key: 'cohort', label: '기수' },
  { key: 'appliedAt', label: '지원일' },
  { key: 'interviewAt', label: '면접 일시' },
  { key: 'interviewLocation', label: '면접 장소' },
]
const INTERVIEW_VARIABLES = new Set(['interviewAt', 'interviewLocation'])

/** 그 템플릿에서 쓸 수 있는 변수: 면접 일시 · 장소는 서류 합격에서만 */
export const variablesFor = (key: MailTemplateKey): readonly MailVariable[] => (key === 'DOC_PASS' ? MAIL_VARIABLES : MAIL_VARIABLES.filter((v) => !INTERVIEW_VARIABLES.has(v.key)))

export const SUBJECT_MAX = 100
export const BODY_MAX = 5000

const VARIABLE_RE = /\{\{\s*([^{}]*?)\s*\}\}/g

/** 그 템플릿에서 못 쓰는 변수 ('{{phone}}', 서류 불합격의 '{{interviewAt}}') */
export function unknownVariables(text: string, key: MailTemplateKey): string[] {
  const allowed = new Set(variablesFor(key).map((v) => v.key))
  const found = new Set<string>()
  for (const m of text.matchAll(VARIABLE_RE)) if (!allowed.has(m[1])) found.add(m[0])
  return [...found]
}

/** 저장 전 확인 (API-RCT-023 400 과 같은 문구) */
export function validateTemplate(key: MailTemplateKey, input: { subject: string; bodyMarkdown: string }): Record<string, string> {
  const errors: Record<string, string> = {}
  const check = (field: 'subject' | 'bodyMarkdown', value: string, empty: string, max: number) => {
    const bad = unknownVariables(value, key)
    if (!value.trim()) errors[field] = empty
    else if (value.length > max) errors[field] = `${max.toLocaleString()}자 안으로 줄여 주세요.`
    else if (bad.length) errors[field] = `사용할 수 없는 변수가 있습니다: ${bad.join(' ')}`
  }
  check('subject', input.subject, '메일 제목을 입력해 주세요.', SUBJECT_MAX)
  check('bodyMarkdown', input.bodyMarkdown, '본문을 입력해 주세요.', BODY_MAX)
  return errors
}

export type MailValues = Record<string, string>

/** 변수 바꾸기. 모르는 변수는 그대로 둔다 */
export const renderMail = (text: string, values: MailValues) => text.replace(VARIABLE_RE, (whole, k: string) => (Object.hasOwn(values, k) ? values[k] : whole))

/** 테스트 메일 · 템플릿 미리보기 예시 값 (API-RCT-034: sampleAid 가 없으면 예시 값) */
export const EXAMPLE_VALUES: MailValues = {
  name: '예시 지원자',
  major: '컴퓨터공학전공',
  email: 'applicant@example.com',
  cohort: '5기',
  appliedAt: '2027.02.20 (토)',
  interviewAt: '2027.03.06 (토) 14:00',
  interviewLocation: '신공학관 회의실',
}

/** 커서 위치에 변수 넣기: 새 글과 커서 자리 */
export function insertAt(text: string, insert: string, start: number, end = start): { text: string; caret: number } {
  const a = Math.max(0, Math.min(start, text.length))
  const b = Math.max(a, Math.min(end, text.length))
  return { text: text.slice(0, a) + insert + text.slice(b), caret: a + insert.length }
}

// ── 발송 ──
/** API-RCT-024 stage: 결과의 '면접 전형'이 메일에서는 FINAL */
export type MailStage = 'DOCUMENT' | 'FINAL'
export const MAIL_STAGE: Record<Stage, MailStage> = { DOCUMENT: 'DOCUMENT', INTERVIEW: 'FINAL' }
export const RESULT_STAGE: Record<MailStage, Stage> = { DOCUMENT: 'DOCUMENT', FINAL: 'INTERVIEW' }
export const MAIL_STAGE_LABEL: Record<MailStage, string> = { DOCUMENT: '서류 결과', FINAL: '최종 결과' }
/** 결과 전형 → 메일 이름 (이력 · 화면) */
export const STAGE_MAIL_LABEL: Record<Stage, string> = { DOCUMENT: '서류 결과 메일', INTERVIEW: '최종 결과 메일' }

/** 결과 → 템플릿 */
export function templateFor(stage: Stage, result: StageResult): MailTemplateKey | null {
  if (result === 'PENDING') return null
  if (stage === 'DOCUMENT') return result === 'PASS' ? 'DOC_PASS' : 'DOC_FAIL'
  return result === 'PASS' ? 'FINAL_PASS' : 'FINAL_FAIL'
}

export type ExcludeReason = 'RESULT_PENDING' | 'INTERVIEW_NOT_SCHEDULED' | 'ALREADY_SENT' | 'DELETED'
export const EXCLUDE_LABEL: Record<ExcludeReason, string> = {
  RESULT_PENDING: '결과 미정',
  INTERVIEW_NOT_SCHEDULED: '면접 일정 없음',
  ALREADY_SENT: '이미 발송 완료',
  DELETED: '삭제됨',
}

/** 발송에서 빠지는 이유 (미리보기 · 발송이 같은 기준, API-RCT-024). 면접 전형은 서류 합격자만 대상 */
export function mailExclusion(a: Pick<Application, 'stages' | 'interview' | 'deleted'>, stage: Stage): ExcludeReason | null {
  if (a.deleted) return 'DELETED'
  if (stage === 'INTERVIEW' && a.stages.DOCUMENT.result !== 'PASS') return 'RESULT_PENDING'
  const st = a.stages[stage]
  if (st.result === 'PENDING') return 'RESULT_PENDING'
  if (st.mailStatus === 'SENT') return 'ALREADY_SENT'
  if (stage === 'DOCUMENT' && st.result === 'PASS' && !a.interview) return 'INTERVIEW_NOT_SCHEDULED'
  return null
}

/** Gmail 일일 발송 한도 (API-RCT-024 quotaWarning) */
export const DAILY_LIMIT = 500

/** API-RCT-024 요청 */
export interface MailSendInput {
  stage: MailStage
  targets: 'ALL' | string[]
}

/** API-RCT-024 dryRun: true 응답. name · sampleName 은 화면용 (명세에 없음: 빠지는 사람 · 미리보기 주인 이름) */
export interface MailPreview {
  counts: Partial<Record<MailTemplateKey, number>>
  excluded: { aid: string; reason: ExcludeReason; name: string }[]
  previews: { templateKey: MailTemplateKey; subject: string; body: string; sampleName: string }[]
  quotaWarning: { total: number; dailyLimit: number } | null
}

/** API-RCT-024 dryRun: false 응답 (202) */
export interface MailSendStarted {
  jobId: string
  total: number
  excluded: number
}

/** 실패 사유. MAIL_AUTH_FAILED 면 Gmail 계정 재연결이 필요 (API-RCT-025 · 029) */
export type MailError = 'INVALID_EMAIL' | 'MAIL_AUTH_FAILED' | 'SEND_FAILED'
export const MAIL_ERROR_LABEL: Record<MailError, string> = {
  INVALID_EMAIL: '받는 주소 오류: 지원서 상세에서 이메일을 고친 뒤 다시 보내 주세요.',
  MAIL_AUTH_FAILED: '동아리 Gmail 계정 연결이 끊겼습니다. 개발 담당에게 다시 연결을 요청해 주세요.',
  SEND_FAILED: '일시 오류로 보내지 못했습니다. 다시 보내 주세요.',
}
/** 이력에 남기는 짧은 사유 */
export const MAIL_ERROR_SHORT: Record<MailError, string> = { INVALID_EMAIL: '받는 주소 오류', MAIL_AUTH_FAILED: 'Gmail 계정 연결 끊김', SEND_FAILED: '일시 오류' }
export const mailErrorLabel = (e: string) => (e in MAIL_ERROR_LABEL ? MAIL_ERROR_LABEL[e as MailError] : e)

/** API-RCT-025 응답 */
export interface MailJob {
  jobId: string
  status: 'RUNNING' | 'DONE'
  attempt: number
  total: number
  sent: number
  failed: number
  failures: { aid: string; name: string; error: string }[]
}

export type ResendSkip = 'ALREADY_SENT' | 'NOT_IN_JOB' | 'DELETED'

/** API-RCT-026 응답 (202) */
export interface MailResendStarted {
  jobId: string
  attempt: number
  requeued: number
  skipped: { aid: string; reason: ResendSkip }[]
}

/** API-RCT-034 응답 */
export interface TestMailSent {
  sentTo: string
  sentAt: IsoTime
}

/** 이메일 가리기: 'ab***@example.com' */
export const maskEmail = (email: string) => email.replace(/^(.{2})[^@]*/, '$1***')

// ── store ──
/** 발송 작업 (저장소 안. 화면은 MailJob 으로 본다) */
export interface MailJobRecord {
  jobId: string
  rid: string
  stage: Stage
  /** 발송 당시 템플릿 (버전 고정) */
  templates: Partial<Record<MailTemplateKey, Pick<ResultMailTemplate, 'subject' | 'bodyMarkdown' | 'version'>>>
  attempt: number
  createdAt: IsoTime
  createdBy: string
  items: { aid: string; name: string; templateKey: MailTemplateKey; state: 'QUEUED' | 'SENT' | 'FAILED'; error: MailError | null; tries: number }[]
}

export function jobView(j: MailJobRecord): MailJob {
  const sent = j.items.filter((i) => i.state === 'SENT').length
  const failures = j.items.filter((i) => i.state === 'FAILED')
  return {
    jobId: j.jobId,
    status: j.items.some((i) => i.state === 'QUEUED') ? 'RUNNING' : 'DONE',
    attempt: j.attempt,
    total: j.items.length,
    sent,
    failed: failures.length,
    failures: failures.map((i) => ({ aid: i.aid, name: i.name, error: i.error ?? 'SEND_FAILED' })),
  }
}

/**
 * 예시 발송 결과 (실제로 보내지 않는다): 주소가 bounce 로 시작하면 주소 오류, busy 로 시작하면 처음 한 번만 일시 오류.
 */
export function simulateMail(email: string, tries: number): MailError | null {
  const local = email.split('@')[0].toLowerCase()
  if (local.startsWith('bounce')) return 'INVALID_EMAIL'
  if (local.startsWith('busy') && tries <= 1) return 'SEND_FAILED'
  return null
}
