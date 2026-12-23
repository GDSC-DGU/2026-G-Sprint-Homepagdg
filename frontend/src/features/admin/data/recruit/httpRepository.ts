import { AdminRepoError, notReady, type AdminErrorCode } from '../common/errors'
import type { RecruitRepository } from './repository'
import type { ScoringStatus } from './applications'
import { normalizeQuestions, type FormStatus, type Recruitment, type RecruitmentStatus, type RoundCriteria, type RoundCriteriaItem, type RoundForm, type RoundQuestion } from './rounds'
import type { ApplyState } from '@/features/apply/data/types'

/**
 * 모집 관리 저장소의 실제 서버 구현 (VITE_ADMIN_RECRUIT=live). 명세: docs/api/openapi.yaml.
 * 서버에 있는 API 만 부른다: 회차 006~008 · 지원폼 009~011 · 평가 기준 012 · 013 · 재채점 014.
 * 아직 서버에 없는 API(015~034: 지원서 · 결과 · 메일 · 합격자 등록)는 NOT_READY 로 알린다.
 * 주소: {baseUrl}/v1/admin/... (baseUrl 기본 '/api'). 로그인한 운영진의 access token 을 Authorization: Bearer 로 붙인다.
 * 응답 { success: true, data } 는 data 만, { success: false, code, message } 는 AdminRepoError(상태 코드 → code, 서버 문장 그대로)로 던진다.
 * 서버 응답에 없는 화면용 값은 여기서 채운다 (아래 to… 함수 주석).
 */
export interface HttpRecruitOptions {
  baseUrl?: string
  fetcher?: typeof fetch
  /** Authorization: Bearer 에 붙일 값 (로그인 전이면 null). 부를 때마다 읽는다 */
  getAccessToken: () => string | null
  /** 저장 · 변경이 성공한 뒤 (화면이 목록 · 폼을 다시 받게) */
  onChange?: () => void
}

/** API-RCT-006 목록 한 줄 · 008 응답. 006 에는 tracks · noticeMarkdown 이 없고, 008 에는 applicationCount 가 없다 */
interface RecruitmentDto {
  rid: string
  cohort: number
  title: string
  status: RecruitmentStatus
  applyStartAt: string
  applyEndAt: string
  applyState: ApplyState
  applicationCount?: number
  tracks?: string[]
  noticeMarkdown?: string | null
}

/** API-RCT-009 응답 */
interface FormDto {
  version: number
  status: FormStatus
  publishedVersion: number | null
  questions: RoundQuestion[]
  updatedBy: string | null
  updatedAt: string | null
}

const STATUS_CODE: Record<number, AdminErrorCode> = {
  400: 'VALIDATION',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  423: 'LOCKED',
  429: 'RATE_LIMITED',
  502: 'MAIL_FAILED',
}
const UNREADABLE = '서버 응답을 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.'

/** 아직 한 번도 저장하지 않은 회차의 지원폼 (화면의 '아직 저장한 버전이 없습니다') */
export const EMPTY_ROUND_FORM: RoundForm = { version: 0, status: 'DRAFT', publishedVersion: null, questions: [], updatedBy: null, updatedAt: null }
/** 아직 저장하지 않은 평가 기준 */
export const EMPTY_ROUND_CRITERIA: RoundCriteria = { version: 0, items: [], updated: null }

export function createHttpRecruitRepository({ baseUrl = '/api', fetcher = (...args) => fetch(...args), getAccessToken, onChange }: HttpRecruitOptions): RecruitRepository {
  const call = async <T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, body?: unknown): Promise<T> => {
    const token = getAccessToken()
    let res: Response
    try {
      res = await fetcher(`${baseUrl}/v1/admin${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new AdminRepoError('NETWORK', '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.')
    }
    let json: unknown = null
    try {
      json = await res.json()
    } catch {
      // 본문 없음 · JSON 아님 → 아래에서 상태 코드로
    }
    if (res.ok && isSuccess<T>(json)) return json.data
    const code = res.ok ? 'NETWORK' : (STATUS_CODE[res.status] ?? 'NETWORK')
    if (isFailure(json)) throw new AdminRepoError(code, json.message || UNREADABLE, { detail: { code: json.code, status: res.status } })
    throw new AdminRepoError(code, UNREADABLE, { detail: { status: res.status } })
  }
  /** 저장 · 변경: 성공하면 onChange */
  const change = async <T>(run: Promise<T>): Promise<T> => {
    const v = await run
    onChange?.()
    return v
  }
  /**
   * 아직 저장한 적이 없으면 서버가 404 를 준다(009 '지원폼이 없습니다.' · 012 '평가 기준이 없습니다.').
   * 화면은 회차를 006 목록에서 고르므로 여기서 404 는 '아직 없음'이다 → 빈 값으로. 서버가 200 빈 값으로 바꿔도 그대로 돈다.
   */
  const orEmpty = async <T>(run: Promise<T>, empty: T): Promise<T> => {
    try {
      return await run
    } catch (e) {
      if (e instanceof AdminRepoError && e.code === 'NOT_FOUND') return empty
      throw e
    }
  }
  const seg = (id: string) => encodeURIComponent(id)

  /** 회차별로 마지막에 받은 값: 006 · 008 이 서로 없는 칸(tracks · noticeMarkdown · applicationCount)을 메운다 */
  const known = new Map<string, Recruitment>()
  const remember = (d: RecruitmentDto, previousRid = d.rid): Recruitment => {
    const r = toRecruitment(d, known.get(previousRid))
    if (previousRid !== d.rid) known.delete(previousRid)
    known.set(r.rid, r)
    return r
  }

  return {
    // ── 모집 회차 (006~008) ──
    listRecruitments: async () => {
      const d = await call<{ recruitments: RecruitmentDto[]; pagination: { page: number; pageSize: number; totalCount: number; totalPages: number } }>('GET', '/recruitments?page=1&pageSize=100')
      return { items: d.recruitments.map((r) => remember(r)), total: d.pagination.totalCount, page: d.pagination.page, pageSize: d.pagination.pageSize, totalPages: d.pagination.totalPages }
    },
    createRecruitment: (input) => change(call<{ rid: string; cohort: number; status: RecruitmentStatus }>('POST', '/recruitments', input)),
    updateRecruitment: (rid, patch) => change(call<RecruitmentDto>('PATCH', `/recruitments/${seg(rid)}`, patch).then((d) => remember(d, rid))),

    // ── 지원폼 (009~011) ──
    getRoundForm: (rid) => orEmpty(call<FormDto>('GET', `/recruitments/${seg(rid)}/form`).then(toRoundForm), EMPTY_ROUND_FORM),
    saveRoundForm: (rid, questions) => change(call<{ version: number; status: FormStatus }>('PUT', `/recruitments/${seg(rid)}/form`, { questions: normalizeQuestions(questions) })),
    publishRoundForm: (rid, version) => change(call<{ publishedVersion: number }>('POST', `/recruitments/${seg(rid)}/form/publish`, { version })),

    // ── 평가 기준 (012 · 013) ──
    getRoundCriteria: (rid) => orEmpty(call<{ version: number; items: RoundCriteriaItem[] }>('GET', `/recruitments/${seg(rid)}/criteria`).then(toRoundCriteria), EMPTY_ROUND_CRITERIA),
    saveRoundCriteria: (rid, items) =>
      change(
        call<{ version: number; needsRescore: number | null }>('PUT', `/recruitments/${seg(rid)}/criteria`, { items }).then((r) => ({
          version: r.version,
          // 서버가 개수를 세다 실패하면 null (저장은 성공): 안내를 띄우지 않는다
          needsRescore: r.needsRescore ?? 0,
        })),
      ),

    // ── 지원서 (014만 서버에 있음) ──
    rescoreApplication: (aid) => change(call<{ aid: string; scoringStatus: ScoringStatus; criteriaVersion: number }>('POST', `/applications/${seg(aid)}/rescore`)),
    listApplications: async () => notReady('API-RCT-015'),
    getApplication: async () => notReady('API-RCT-016'),
    deleteApplication: async () => notReady('API-RCT-033'),
    saveReview: async () => notReady('API-RCT-018'),
    changeResults: async () => notReady('API-RCT-019'),
    setStageLock: async () => notReady('API-RCT-020'),
    setInterview: async () => notReady('API-RCT-021'),
    updateApplicantEmail: async () => notReady('API-RCT-032'),

    // ── 결과 메일 · 합격자 등록 (서버에 아직 없음) ──
    listMailTemplates: async () => notReady('API-RCT-022'),
    saveMailTemplate: async () => notReady('API-RCT-023'),
    sendMailTemplateTest: async () => notReady('API-RCT-034'),
    previewResultMails: async () => notReady('API-RCT-024'),
    sendResultMails: async () => notReady('API-RCT-024'),
    getMailJob: async () => notReady('API-RCT-025'),
    resendMailJob: async () => notReady('API-RCT-026'),
    registerMembers: async () => notReady('API-RCT-027'),
  }
}

/**
 * 006 · 008 → 화면 회차. 서버에 없는 칸:
 * - tracks · noticeMarkdown: 006 에 없다 → 008 로 받은 값, 없으면 빈 값
 * - applicationCount: 008 에 없다 → 006 으로 받은 값
 * - closedManually: applyState 가 CLOSED_MANUALLY 인지로
 * - created · updated: 서버가 주지 않는다 (null)
 */
function toRecruitment(d: RecruitmentDto, prev: Recruitment | undefined): Recruitment {
  return {
    rid: d.rid,
    cohort: d.cohort,
    title: d.title,
    status: d.status,
    applyStartAt: d.applyStartAt,
    applyEndAt: d.applyEndAt,
    tracks: d.tracks ?? prev?.tracks ?? [],
    noticeMarkdown: d.noticeMarkdown ?? prev?.noticeMarkdown ?? '',
    applyState: d.applyState,
    applicationCount: d.applicationCount ?? prev?.applicationCount ?? 0,
    closedManually: d.applyState === 'CLOSED_MANUALLY',
    created: null,
    updated: null,
  }
}

/** 009 → 화면 지원폼. 문항은 저장할 때와 같은 모양으로 (텍스트 문항의 빈 options · 빈 trackOnly 빼기): 편집기의 '바뀜' 비교가 맞게 */
const toRoundForm = (d: FormDto): RoundForm => ({ ...d, questions: normalizeQuestions(d.questions) })

/** 012 → 화면 평가 기준. 마지막 수정 기록은 서버가 주지 않는다 */
const toRoundCriteria = (d: { version: number; items: RoundCriteriaItem[] }): RoundCriteria => ({ version: d.version, items: d.items, updated: null })

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isSuccess = <T>(v: unknown): v is { success: true; data: T } => isObject(v) && v.success === true && 'data' in v
const isFailure = (v: unknown): v is { success: false; code: string; message: string } => isObject(v) && v.success === false && typeof v.code === 'string'
