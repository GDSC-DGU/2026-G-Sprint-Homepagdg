import { notReady } from '../common/errors'
import { COMMON_ERRORS, inOurWords, seg, type AdminCall, type KnownErrors } from '../common/http'
import type { IsoTime } from '../common/types'
import type { QuestionType } from '@/features/apply/data/types'
import type { ApplicationDetail, ApplicationRow, HistoryEntry, MailStatus, RegisterResponse, ResultChangeResponse, ResultSummary, Review, ScoringItem, ScoringStatus, Stage, StageLock, StageState } from './applications'
import type { ApplicationMethods } from './repository'
import { UNLOCKED } from './rounds'

/**
 * 지원자 심사의 실제 서버 구현 (VITE_ADMIN_APPLICANTS=live). 명세: docs/api/openapi.yaml RCT-014~021 · 027 · 032 · 033.
 * 모집 저장소(httpRepository.ts)가 섞어 쓴다. 예시 구현은 applicationsMock.ts.
 * 화면에 필요한데 명세의 응답에 아직 없는 값은 아래 Dto 에 '명세에 없음'으로 적었다. 백엔드가 DB 에 이미 두기로 한 값이다 (backend/docs/rct-data-model.md 3-1 · 3-5 · 3-6).
 */
/** API-RCT-015. stage 는 '그 전형의 결과로 본 목록'이다: DOCUMENT 는 지원자 모두, INTERVIEW 는 서류 합격자만 */
interface ListDto {
  applications: (ApplicationRow & {
    /** 명세에 없음: 회원으로 등록했는지 */
    registered?: boolean
  })[]
  pagination: { page: number; pageSize: number; totalCount: number; totalPages: number }
  summary: ResultSummary
  /** 명세에 없음: 고른 전형을 확정했는지 (020 응답과 같은 모양) */
  lock?: StageLock | null
}

/** API-RCT-016 */
interface DetailDto {
  aid: string
  /** 명세에 없음 */
  rid?: string
  applicant: { name: string; studentId: string; major: string; email: string; phone?: string | null }
  track: string
  submittedAt: IsoTime
  answers: { questionId: string; title: string; type: QuestionType; value?: string | null; values?: string[] | null }[]
  scoring: {
    status: ScoringStatus
    criteriaVersion: number | null
    totalScore: number | null
    items?: ScoringItem[] | null
    model?: string | null
    scoredAt?: IsoTime | null
    /** 명세에 없음: 실패 사유 코드 */
    error?: string | null
    /** 명세에 없음: 답변에 AI 에게 지시하는 문장이 있었는지 */
    instructionIgnored?: boolean | null
  }
  stages: {
    DOCUMENT: StageState
    INTERVIEW: Omit<StageState, 'mailStatus'> & {
      /** 명세에 없음 */
      mailStatus?: MailStatus
      interviewAt?: IsoTime | null
      location?: string | null
      /** 명세에 없음 */
      durationMin?: number | null
      /** 명세에 없음: 면접관 userId */
      interviewers?: string[] | null
    }
  }
  /** reviewerId 는 명세에 없음 (내 의견을 알아보는 데 쓴다) */
  reviews: (Omit<Review, 'reviewerId'> & Partial<Pick<Review, 'reviewerId'>>)[]
  history: HistoryEntry[]
  /** 명세에 없음: 두 전형을 확정했는지 */
  locks?: Partial<Record<Stage, StageLock | null>> | null
  /** 명세에 없음: 회원으로 등록했는지 */
  registered?: boolean
}

const GONE = { NOT_FOUND: { message: '지원서를 찾을 수 없습니다. 삭제되었을 수 있습니다.' } } satisfies KnownErrors
const RECHECK = '입력한 내용을 확인해 주세요.'

/** 채점 실패 사유 코드 → 화면 문장 (backend scoring.error). 모르는 코드는 적지 않는다 */
const SCORING_ERROR: Record<string, string> = {
  AI_UNAVAILABLE: 'AI가 응답하지 않았습니다.',
  SCORING_TIMEOUT: 'AI가 시간 안에 응답하지 않았습니다.',
  AI_VALIDATION_FAILED: 'AI의 응답을 읽지 못했습니다.',
  GRADING_INPUT_TOO_LARGE: '답변이 길어 채점하지 못했습니다.',
  CRITERIA_NOT_FOUND: '평가 기준을 찾지 못했습니다.',
  CRITERIA_INVALID: '평가 기준을 읽지 못했습니다.',
}

export function createHttpApplicationMethods(call: AdminCall, { change, criteriaVersion }: { change: <T>(run: Promise<T>) => Promise<T>; criteriaVersion: (rid: string) => Promise<number> }): ApplicationMethods {
  /** 같은 오류 코드도 하는 일마다 뜻이 달라 문장을 따로 둔다 */
  const onRound = (known: KnownErrors = {}) => inOurWords(call, { ...COMMON_ERRORS, ...known })
  const onApplication = (known: KnownErrors = {}) => onRound({ ...GONE, ...known })

  return {
    listApplications: async (rid, { track, stage = 'DOCUMENT', result, scoringStatus, keyword, sort = 'submittedAt', order = sort === 'name' ? 'asc' : 'desc', page = 1, pageSize = 10 }) => {
      const at = (n: number) => {
        const q = new URLSearchParams()
        for (const [k, v] of Object.entries({ track, stage, result, scoringStatus, keyword: keyword?.trim(), sort, order, page: String(n), pageSize: String(pageSize) })) if (v) q.set(k, v)
        return onRound()<ListDto>('GET', `/recruitments/${seg(rid)}/applications?${q}`)
      }
      let d = await at(page)
      // 줄어든 목록의 뒤쪽을 열면(빈 쪽) 마지막 쪽을 다시 받는다
      if (page > d.pagination.totalPages && d.pagination.totalCount > 0) d = await at(d.pagination.totalPages)
      const { totalCount, totalPages } = d.pagination
      return { items: d.applications, total: totalCount, page: totalCount > 0 ? d.pagination.page : 1, pageSize: d.pagination.pageSize, totalPages: Math.max(1, totalPages), summary: d.summary, lock: d.lock ?? UNLOCKED }
    },

    getApplication: async (aid) => {
      const d = await onApplication()<DetailDto>('GET', `/applications/${seg(aid)}`)
      // 회차를 모르면 결과도 바꿀 수 없다. 잘못된 주소를 부르지 않게 여기서 멈춘다
      if (!d.rid) notReady('API-RCT-016 rid')
      return toDetail(d, d.rid, await criteriaVersion(d.rid))
    },

    deleteApplication: async (aid, reason) => {
      const run = onApplication({ VALIDATION_FAILED: { message: '삭제 사유를 입력해 주세요.', field: 'reason' }, ALREADY_REGISTERED: { message: '회원으로 등록한 지원자의 지원서는 삭제할 수 없습니다.' } })
      await change(run<null>('DELETE', `/applications/${seg(aid)}`, { reason: reason.trim() }))
    },

    saveReview: (aid, { memo, manualScore }) => change(onApplication({ VALIDATION_FAILED: { message: RECHECK } })<{ aid: string; updatedAt: IsoTime }>('PATCH', `/applications/${seg(aid)}/review`, { memo, manualScore })),

    changeResults: (rid, stage, changes) => change(onRound({ STAGE_CONFIRMED: { message: '확정한 결과라 바꿀 수 없습니다. 먼저 확정을 해제해 주세요.' } })<ResultChangeResponse>('PATCH', `/recruitments/${seg(rid)}/results`, { stage, changes })),

    setStageLock: (rid, stage, { locked, reason }) =>
      change(
        onRound({ VALIDATION_FAILED: { message: '해제 사유를 입력해 주세요.', field: 'reason' }, RESULTS_INCOMPLETE: { message: '결과가 미정인 지원자가 남아 있습니다. 모두 정한 뒤 확정해 주세요.' } })<{ stage: Stage } & StageLock>('PUT', `/recruitments/${seg(rid)}/stages/${stage}/lock`, { locked, ...(locked ? {} : { reason: reason?.trim() }) }),
      ),

    setInterview: (aid, input) =>
      change(
        onApplication({
          VALIDATION_FAILED: { message: RECHECK },
          NOT_ELIGIBLE: { message: '서류 합격자만 면접 일정을 정할 수 있습니다.' },
          SLOT_CONFLICT: { message: '면접관의 다른 면접과 시간이 겹칩니다. 시간이나 면접관을 바꿔 주세요.', field: 'interviewers' },
        })<{ aid: string; interviewAt: IsoTime; noticeRequired: boolean }>('PUT', `/applications/${seg(aid)}/interview`, input),
      ),

    rescoreApplication: (aid) =>
      change(
        onApplication({
          SCORING_IN_PROGRESS: { message: '이미 채점하고 있습니다. 잠시 뒤 다시 확인해 주세요.' },
          STAGE_CONFIRMED: { message: '서류 결과를 확정해 다시 채점할 수 없습니다.' },
          CRITERIA_NOT_READY: { message: '평가 기준을 먼저 저장해 주세요.' },
        })<{ aid: string; scoringStatus: ScoringStatus; criteriaVersion: number }>('POST', `/applications/${seg(aid)}/rescore`),
      ),

    updateApplicantEmail: (aid, email) =>
      change(
        onApplication({
          VALIDATION_FAILED: { message: '이메일 형식을 확인해 주세요. 예: name@example.com', field: 'email' },
          APPLICATION_DUPLICATED: { message: '다른 지원자가 사용하는 이메일입니다. 이메일을 확인해 주세요.', field: 'email' },
        })<{ aid: string; email: string; updatedAt: IsoTime }>('PATCH', `/applications/${seg(aid)}/applicant-email`, { email }),
      ),

    registerMembers: (rid, aids) => change(onRound({ STAGE_NOT_CONFIRMED: { message: '면접 결과를 먼저 확정해 주세요.' } })<RegisterResponse>('POST', `/recruitments/${seg(rid)}/members`, { aids })),
  }
}

/** 지원자 API 를 켜기 전: 화면은 '지원자 기능을 준비하고 있습니다'로 보인다 */
export const applicationsNotReady: ApplicationMethods = {
  listApplications: async () => notReady('API-RCT-015'),
  getApplication: async () => notReady('API-RCT-016'),
  deleteApplication: async () => notReady('API-RCT-033'),
  saveReview: async () => notReady('API-RCT-018'),
  changeResults: async () => notReady('API-RCT-019'),
  setStageLock: async () => notReady('API-RCT-020'),
  setInterview: async () => notReady('API-RCT-021'),
  rescoreApplication: async () => notReady('API-RCT-014'),
  updateApplicantEmail: async () => notReady('API-RCT-032'),
  registerMembers: async () => notReady('API-RCT-027'),
}

/** 016 → 화면 지원서 */
function toDetail(d: DetailDto, rid: string, criteriaVersion: number): ApplicationDetail {
  const { scoring, stages } = d
  const iv = stages.INTERVIEW
  return {
    aid: d.aid,
    rid,
    applicant: { ...d.applicant, phone: d.applicant.phone ?? '' },
    track: d.track,
    submittedAt: d.submittedAt,
    answers: d.answers.map(({ questionId, title, type, value, values }) => ({ questionId, title, type, value: value ?? values?.join(', ') ?? '' })),
    scoring: {
      status: scoring.status,
      criteriaVersion: scoring.criteriaVersion,
      totalScore: scoring.totalScore,
      items: scoring.items ?? [],
      model: scoring.model ?? null,
      scoredAt: scoring.scoredAt ?? null,
      failReason: (scoring.error && SCORING_ERROR[scoring.error]) || null,
      instructionIgnored: scoring.instructionIgnored === true,
    },
    stages: {
      DOCUMENT: stages.DOCUMENT,
      INTERVIEW: {
        result: iv.result,
        resultFixed: iv.resultFixed,
        mailStatus: iv.mailStatus ?? 'NOT_SENT',
        interviewAt: iv.interviewAt ?? null,
        location: iv.location ?? null,
        durationMin: iv.durationMin ?? null,
        interviewers: iv.interviewers ?? [],
      },
    },
    reviews: d.reviews.map((r) => ({ ...r, reviewerId: r.reviewerId ?? null })),
    history: d.history,
    locks: { DOCUMENT: d.locks?.DOCUMENT ?? UNLOCKED, INTERVIEW: d.locks?.INTERVIEW ?? UNLOCKED },
    criteriaVersion,
    registered: d.registered ?? false,
  }
}
