import { dotDate, koreanDate, koreanDay, weekday } from '@/lib/date'
import type { Answer, Applicant, ApplicationForm, ApplicationRequest, ApplyDraft, ApplyStep, Consents, CurrentRecruitment, FormQuestion, QuestionType } from './types'

/**
 * 지원서 규칙 (DOM 없음, apply.test.ts 에 테스트). 화면과 예시 저장소가 같이 쓴다.
 * 길이 · 형식은 API 명세(API-RCT-002 · 005)와 같은 값. 서버도 같은 검사를 다시 한다: 화면 검사는 빨리 알려 주려는 것일 뿐이다.
 */

/** 문항 타입별 기본 최대 글자 수 (문항에 maxLength 가 있으면 그것) */
export const DEFAULT_MAX: Record<QuestionType, number | undefined> = {
  SHORT_TEXT: 100,
  LONG_TEXT: 1000,
  URL: 2048,
  SINGLE_CHOICE: undefined,
  MULTI_CHOICE: undefined,
}

export const maxLengthOf = (q: Pick<FormQuestion, 'type' | 'maxLength'>) => q.maxLength ?? DEFAULT_MAX[q.type]

export const isStudentId = (s: string) => /^\d{10}$/.test(s.trim())
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())
/** 주소 앞에 https:// 가 없으면 붙인다 ('github.com/이름' 으로 적어도 되게). 비었으면 그대로 */
export const fullUrl = (s: string) => {
  const v = s.trim()
  return v && !/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? `https://${v}` : v
}
/** http · https 이고 점이 든 주소만 */
export const isHttpUrl = (s: string) => {
  try {
    const u = new URL(s.trim())
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.') && !/\s/.test(s.trim())
  } catch {
    return false
  }
}
/** 010-1234-5678 · 01012345678 (숫자 10~11자리) */
export const isPhone = (s: string) => /^\d{10,11}$/.test(s.replace(/[\s-]/g, ''))

/** 오류 칸 이름: 'applicant.name' · 'track' · 'q:<questionId>' · 'consents' */
export type ApplyErrors = Partial<Record<string, string>>
export const qKey = (questionId: string) => `q:${questionId}`

export const hasErrors = (e: ApplyErrors) => Object.values(e).some(Boolean)

/** 기본 정보 칸 (화면 순서 · 이름 · 필수 여부). 연락처(phone)는 선택 (2026-11-17 결정) */
export const APPLICANT_FIELDS: readonly { key: keyof Applicant; label: string; required: boolean }[] = [
  { key: 'name', label: '이름', required: true },
  { key: 'studentId', label: '학번', required: true },
  { key: 'major', label: '학과(전공)', required: true },
  { key: 'email', label: '이메일', required: true },
  { key: 'phone', label: '연락처', required: false },
]

const EMPTY_TEXT: Record<keyof Applicant, string> = {
  name: '이름을 입력해 주세요.',
  studentId: '학번 숫자 10자리를 입력해 주세요.',
  major: '학과(전공)를 입력해 주세요.',
  email: '이메일 주소를 입력해 주세요.',
  phone: '연락처를 입력해 주세요.',
}

export function applicantError(key: keyof Applicant, raw: string): string | null {
  const v = raw.trim()
  const field = APPLICANT_FIELDS.find((f) => f.key === key)
  if (!v) return field?.required ? EMPTY_TEXT[key] : null
  if (key === 'studentId' && !isStudentId(v)) return `학번 숫자 10자리를 모두 입력해 주세요. 지금은 ${v.length}자리입니다.`
  if (key === 'email' && !isEmail(v)) return '이메일 형식을 확인해 주세요. 예: name@example.com'
  if (key === 'phone' && !isPhone(v)) return '연락처를 끝까지 입력해 주세요. 예: 010-1234-5678'
  if ((key === 'name' || key === 'major') && v.length > 100) return '100자 이내로 입력해 주세요.'
  return null
}

/** 최대 글자 수를 얼마나 넘었는지 (넘지 않으면 0) */
export const overBy = (q: Pick<FormQuestion, 'type' | 'maxLength'>, raw: string | string[] | undefined): number => {
  const max = maxLengthOf(q)
  return max && typeof raw === 'string' ? Math.max(0, raw.trim().length - max) : 0
}

/** 문항 하나의 답 검사. 맞으면 null */
export function answerError(q: FormQuestion, raw: string | string[] | undefined): string | null {
  if (q.type === 'MULTI_CHOICE') {
    const picked = Array.isArray(raw) ? raw : []
    if (picked.length === 0) return q.required ? '하나 이상 선택해 주세요.' : null
    return picked.every((p) => q.options?.includes(p)) ? null : '보기 중에서 선택해 주세요.'
  }
  const v = (typeof raw === 'string' ? raw : '').trim()
  if (!v) return q.required ? (q.type === 'SINGLE_CHOICE' ? '하나를 선택해 주세요.' : '답변을 입력해 주세요.') : null
  if (q.type === 'SINGLE_CHOICE') return q.options?.includes(v) ? null : '보기 중에서 선택해 주세요.'
  if (q.type === 'URL' && !isHttpUrl(fullUrl(v))) return '주소를 확인해 주세요. 예: github.com/이름'
  const over = overBy(q, v)
  if (over) return `${maxLengthOf(q)!.toLocaleString()}자 이내로 작성해 주세요. ${over.toLocaleString()}자를 줄여야 합니다.`
  return null
}

/** 고른 파트에게 보이는 문항 (trackOnly 가 비었으면 모두에게) */
export const visibleQuestions = (form: Pick<ApplicationForm, 'questions'>, track: string) => form.questions.filter((q) => !q.trackOnly?.length || q.trackOnly.includes(track))

/** 지원서 전체 검사. 오류가 없으면 빈 객체 */
export function validateDraft(form: Pick<ApplicationForm, 'questions'>, tracks: readonly string[], draft: ApplyDraft, consents: Consents): ApplyErrors {
  const out: ApplyErrors = {}
  for (const f of APPLICANT_FIELDS) {
    const err = applicantError(f.key, draft.applicant[f.key])
    if (err) out[`applicant.${f.key}`] = err
  }
  if (!tracks.includes(draft.track)) out.track = '지원할 파트를 선택해 주세요.'
  for (const q of visibleQuestions(form, draft.track)) {
    const err = answerError(q, draft.answers[q.questionId])
    if (err) out[qKey(q.questionId)] = err
  }
  if (!consents.privacy || !consents.ai) out.consents = '두 항목에 모두 동의해야 제출할 수 있습니다.'
  return out
}

/** API-RCT-005 요청 본문: 앞뒤 공백을 지우고, 안 보이는 문항 · 빈 답은 빼고, 복수 선택은 values 로 */
export function toRequest(form: ApplicationForm, draft: ApplyDraft, consents: Consents): ApplicationRequest {
  const answers: Answer[] = []
  for (const q of visibleQuestions(form, draft.track)) {
    const raw = draft.answers[q.questionId]
    if (q.type === 'MULTI_CHOICE') {
      const values = Array.isArray(raw) ? raw.filter((v) => q.options?.includes(v)) : []
      if (values.length) answers.push({ questionId: q.questionId, values })
    } else {
      const text = typeof raw === 'string' ? raw.trim() : ''
      const value = q.type === 'URL' ? fullUrl(text) : text
      if (value) answers.push({ questionId: q.questionId, value })
    }
  }
  const a = draft.applicant
  return {
    applicant: { name: a.name.trim(), studentId: a.studentId.trim(), major: a.major.trim(), email: a.email.trim(), phone: a.phone.trim() },
    track: draft.track,
    answers,
    privacyConsent: consents.privacy,
    formVersion: form.formVersion,
  }
}

/* ── 단계 ─────────────────────────────── */

/** 단계마다 확인할 칸: 1 기본 정보와 파트, 2 질문, 3 동의 */
export const stepOfError = (key: string): ApplyStep => (key === 'consents' ? 3 : key.startsWith('q:') ? 2 : 1)

/** 그 단계에서 고칠 칸 이름 (화면 순서) */
export const stepProblems = (errors: ApplyErrors, step: ApplyStep): string[] => Object.keys(errors).filter((k) => errors[k] && stepOfError(k) === step)

/** 이 단계의 필수 항목을 몇 개 채웠는지. 확인 단계는 세지 않는다 */
export function stepProgress(form: Pick<ApplicationForm, 'questions'>, tracks: readonly string[], draft: ApplyDraft, step: 1 | 2): { done: number; total: number } {
  if (step === 2) {
    const qs = visibleQuestions(form, draft.track).filter((q) => q.required)
    return { done: qs.filter((q) => !answerError(q, draft.answers[q.questionId])).length, total: qs.length }
  }
  const req = APPLICANT_FIELDS.filter((f) => f.required)
  return { done: req.filter((f) => !applicantError(f.key, draft.applicant[f.key])).length + (tracks.includes(draft.track) ? 1 : 0), total: req.length + 1 }
}

/* ── 지원 파트 ─────────────────────────── */

/** 파트 코드 → 화면 이름 (모르는 코드는 그대로) */
const TRACK_LABEL: Record<string, string> = { FE: 'Frontend', BE: 'Backend', AI: 'AI/ML', DESIGN: 'Product Design', MOBILE: 'Mobile' }
export const trackLabel = (code: string) => TRACK_LABEL[code.toUpperCase()] ?? code

/** 지원 안내의 파트 id(?part=) → 파트 코드 */
const PART_TO_TRACK: Record<string, string> = { frontend: 'FE', backend: 'BE', ai: 'AI', design: 'DESIGN', mobile: 'MOBILE' }

/** 파트 코드 → 지원 안내의 파트 id ('FE' → 'frontend'). 모르는 코드는 undefined */
export const trackPart = (code: string): string | undefined => Object.keys(PART_TO_TRACK).find((k) => PART_TO_TRACK[k] === code.toUpperCase())

/** ?part=frontend 를 열린 파트 코드로 (대소문자 무시, 없으면 '') */
export function presetTrack(tracks: readonly string[], part: string | null): string {
  const code = part ? PART_TO_TRACK[part.toLowerCase()] : undefined
  return tracks.find((t) => t.toUpperCase() === code) ?? ''
}

/* ── 시각 (모두 한국 시간) ─────────────── */

/** ISO 시각 → { ymd: '2027-03-05', time: '23:59' }. 읽지 못하면 null */
export function kstMoment(iso: string | null | undefined): { ymd: string; time: string } | null {
  const t = iso ? Date.parse(iso) : NaN
  if (Number.isNaN(t)) return null
  const s = new Date(t + 9 * 3_600_000).toISOString()
  return { ymd: s.slice(0, 10), time: s.slice(11, 16) }
}

/** '2027.2.24(수) 14:08' */
export function kstDateTime(iso: string): string {
  const m = kstMoment(iso)
  return m ? `${dotDate(m.ymd)}(${weekday(m.ymd)}) ${m.time}` : iso
}

/** 마감 '3월 5일(금) 23:59'. 모르면 '' */
export function endText(iso: string | null | undefined): string {
  const m = kstMoment(iso)
  return m ? `${koreanDay(m.ymd)} ${m.time}` : ''
}

/** 저장한 때: 오늘이면 '14:08', 다른 날이면 '2월 23일 21:40' */
export function savedAtText(savedAt: string, now: string): string {
  const [a, b] = [kstMoment(savedAt), kstMoment(now)]
  if (!a) return ''
  return a.ymd === b?.ymd ? a.time : `${koreanDate(a.ymd)} ${a.time}`
}

/* ── 지원서를 쓸 수 없는 이유 ───────────── */

export type ClosedReason = 'none' | 'soon' | 'ended' | 'preparing' | 'late'

/** 지원서를 쓸 수 없는 이유 (모집 전 · 시작 전 · 마감). 폼을 준비하는 중과 작성하는 사이 마감은 화면이 정한다 */
export function closedReason(current: Pick<CurrentRecruitment, 'applyState' | 'applyStartAt'> | null): ClosedReason {
  if (current?.applyState === 'BEFORE_START' && kstMoment(current.applyStartAt)) return 'soon'
  return current?.applyState === 'ENDED' || current?.applyState === 'CLOSED_MANUALLY' ? 'ended' : 'none'
}

/* ── 임시 보관 ─────────────────────────── */

export const EMPTY_APPLICANT: Applicant = { name: '', studentId: '', major: '', email: '', phone: '' }
export const emptyDraft = (): ApplyDraft => ({ applicant: { ...EMPTY_APPLICANT }, track: '', answers: {} })

/**
 * 쓰던 지원서 임시 보관 (이 브라우저에만, 모집 회차(rid)별 칸). 동의 · 제출 결과는 남기지 않는다.
 * 학번 · 이메일도 함께 남으므로 제출하면 지운다. 어느 단계였는지도 남겨, 다시 들어오면 그 단계부터 연다.
 */
export const draftKey = (rid: string) => `gdgoc-apply-draft-${rid}`

export function loadDraft(rid: string, storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): ApplyDraft {
  const out = emptyDraft()
  try {
    const raw = storage?.getItem(draftKey(rid))
    if (!raw) return out
    const v: unknown = JSON.parse(raw)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out
    const o = v as Record<string, unknown>
    if (o.applicant && typeof o.applicant === 'object') {
      for (const f of APPLICANT_FIELDS) {
        const x = (o.applicant as Record<string, unknown>)[f.key]
        if (typeof x === 'string') out.applicant[f.key] = x
      }
    }
    if (typeof o.track === 'string') out.track = o.track
    if (o.answers && typeof o.answers === 'object' && !Array.isArray(o.answers)) {
      for (const [k, x] of Object.entries(o.answers)) {
        if (typeof x === 'string') out.answers[k] = x
        else if (Array.isArray(x) && x.every((y) => typeof y === 'string')) out.answers[k] = x as string[]
      }
    }
    if (o.step === 1 || o.step === 2 || o.step === 3) out.step = o.step
    if (typeof o.savedAt === 'string') out.savedAt = o.savedAt
    return out
  } catch {
    return out
  }
}

export const isEmptyDraft = (d: ApplyDraft) => !Object.values(d.applicant).some((v) => v.trim()) && !d.track && !Object.values(d.answers).some((v) => (Array.isArray(v) ? v.length : v.trim()))

/** 저장했으면 true. 저장소가 막혀 있거나 가득 찼으면 false (화면이 '저장하지 못했습니다'로 알린다) */
export function saveDraft(rid: string, draft: ApplyDraft, storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = safeStorage()): boolean {
  try {
    if (!storage) return false
    if (isEmptyDraft(draft)) storage.removeItem(draftKey(rid))
    else storage.setItem(draftKey(rid), JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function clearDraft(rid: string, storage: Pick<Storage, 'removeItem'> | undefined = safeStorage()) {
  try {
    storage?.removeItem(draftKey(rid))
  } catch {
    /* 위와 같음 */
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}
