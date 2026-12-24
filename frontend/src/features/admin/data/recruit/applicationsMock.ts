import { isEmail } from '@/features/apply/data/rules'
import { AdminRepoError } from '../common/errors'
import { maskStudentId } from '../common/mask'
import { paginate } from '../common/list'
import { isoNow, requireActor, respond, type MockContext } from '../common/mockContext'
import type { RecruitRepository } from './repository'
import { formatDateTimeLong } from '../../ui/format'
import { SCORING_MODEL } from './rules'
import {
  answerText,
  INTERVIEW_DEFAULT_MIN,
  interviewConflicts,
  MEMO_MAX,
  RESULT_BATCH_MAX,
  STAGE_LABEL,
  resultSkip,
  simulateScoring,
  stageResultLabel,
  summarize,
  totalOf,
  validateInterview,
  type Application,
  type ApplicationDetail,
  type ApplicationRow,
  type HistoryEntry,
  type RegisterResponse,
  type Stage,
} from './applications'
import { bulkRegisterUsers } from '../users/registration'
import { maskEmail } from './mail'
import { UNLOCKED, type RoundRecord } from './rounds'
import type { RecruitState } from './types'

/** 채점 흉내의 빠르기 (밀리초): 다시 채점을 누르면 '분석 중' → 이만큼 뒤 '완료' */
export const SCORING_SIM_MS = 1200

type ApplicationMethods = Pick<
  RecruitRepository,
  'listApplications' | 'getApplication' | 'deleteApplication' | 'saveReview' | 'changeResults' | 'setStageLock' | 'setInterview' | 'rescoreApplication' | 'updateApplicantEmail' | 'registerMembers'
>

/**
 * 지원서 예시 저장소 (API-RCT-014~021 · 032 · 033). recruit 저장소(mockRepository.ts)가 섞어 쓴다.
 * 채점은 흉내만: [다시 채점]하면 '분석 중'으로 바꾸고 조금 뒤 지금 평가 기준으로 점수를 낸다.
 */
export function createMockApplicationMethods(ctx: MockContext): ApplicationMethods {
  const state = () => ctx.store.get('recruit')
  const set = (fn: (s: RecruitState) => RecruitState) => ctx.store.set('recruit', fn)
  const findRound = (rid: string): RoundRecord => {
    const r = state().rounds.find((x) => x.recruitment.rid === rid)
    if (!r) throw new AdminRepoError('NOT_FOUND', '모집 회차를 찾을 수 없습니다.')
    return r
  }
  const find = (aid: string): Application => {
    const a = state().applications.find((x) => x.aid === aid && !x.deleted)
    if (!a) throw new AdminRepoError('NOT_FOUND', '지원서를 찾을 수 없습니다. 삭제되었을 수 있습니다.')
    return a
  }
  const live = (rid: string) => state().applications.filter((a) => a.rid === rid && !a.deleted)
  const update = (aid: string, fn: (a: Application) => Application) => set((s) => ({ ...s, applications: s.applications.map((a) => (a.aid === aid ? fn(a) : a)) }))
  const log = (a: Application, entry: Omit<HistoryEntry, 'at'> & { at?: string }): Application => ({ ...a, history: [{ ...entry, at: entry.at ?? isoNow(ctx) }, ...a.history] })
  const locksOf = (rid: string) => findRound(rid).locks ?? { DOCUMENT: UNLOCKED, INTERVIEW: UNLOCKED }
  const invalid = (fields: Record<string, string>, message = '입력한 내용을 확인해 주세요.') => {
    if (Object.keys(fields).length) throw new AdminRepoError('VALIDATION', message, { fields })
  }

  const toRow = (a: Application, stage: Stage): ApplicationRow => ({
    aid: a.aid,
    name: a.applicant.name,
    maskedStudentId: maskStudentId(a.applicant.studentId),
    major: a.applicant.major,
    track: a.track,
    submittedAt: a.submittedAt,
    aiScore: a.scoring.status === 'DONE' ? a.scoring.totalScore : null,
    scoringStatus: a.scoring.status,
    stage,
    result: a.stages[stage].result,
    resultFixed: a.stages[stage].resultFixed,
    interviewAt: a.interview?.startAt ?? null,
    mailStatus: a.stages[stage].mailStatus,
  })

  const toDetail = (a: Application): ApplicationDetail => {
    const round = findRound(a.rid)
    const form = round.formVersions.find((v) => v.version === a.formVersion) ?? round.formVersions.at(-1)
    const questions = form?.questions ?? []
    const answers = questions.map((q) => ({ questionId: q.questionId, title: q.title, type: q.type, value: answerText(a.answers.find((x) => x.questionId === q.questionId)) }))
    const { stateAt: _stateAt, ...scoring } = a.scoring
    void _stateAt
    return {
      aid: a.aid,
      rid: a.rid,
      applicant: { ...a.applicant },
      track: a.track,
      submittedAt: a.submittedAt,
      answers,
      scoring,
      stages: {
        DOCUMENT: { ...a.stages.DOCUMENT },
        INTERVIEW: { ...a.stages.INTERVIEW, interviewAt: a.interview?.startAt ?? null, location: a.interview?.location ?? null, durationMin: a.interview?.durationMin ?? null, interviewers: a.interview?.interviewers ?? [] },
      },
      reviews: a.reviews,
      history: a.history,
      locks: locksOf(a.rid),
      criteriaVersion: round.criteria.version,
      registered: a.registered,
    }
  }

  /** 채점 흉내: 분석 중인 지원서를 지금 평가 기준으로 끝낸다 (요청 때 버전과 다르면 버린다, API-RCT-028) */
  const finishScoring = (aid: string, version: number) => {
    const a = state().applications.find((x) => x.aid === aid)
    if (!a || a.deleted || a.scoring.status !== 'RUNNING' || a.scoring.criteriaVersion !== version) return
    const round = findRound(a.rid)
    if (round.criteria.version !== version) return
    const at = isoNow(ctx)
    const items = simulateScoring(a.answers, round.criteria.items)
    const total = totalOf(items)
    const before = a.scoring
    update(aid, (x) =>
      log({ ...x, scoring: { status: 'DONE', criteriaVersion: version, totalScore: total, items, model: SCORING_MODEL, scoredAt: at, stateAt: at, failReason: null } }, {
        action: '채점',
        before: before.totalScore === null ? null : `${before.totalScore}점`,
        after: `${total}점`,
        actorName: '시스템',
        at,
      }),
    )
  }

  return {
    listApplications: (rid, query) =>
      respond(() => {
        const round = findRound(rid)
        const stage = query.stage ?? 'DOCUMENT'
        const kw = query.keyword?.trim().toLowerCase()
        const all = live(rid)
        const inStage = stage === 'INTERVIEW' ? all.filter((a) => a.stages.DOCUMENT.result === 'PASS') : all
        const filtered = inStage
          .filter((a) => !query.track || a.track === query.track)
          .filter((a) => !query.result || a.stages[stage].result === query.result)
          .filter((a) => !query.scoringStatus || a.scoring.status === query.scoringStatus)
          .filter((a) => !kw || [a.applicant.name, a.applicant.major, a.applicant.email].some((v) => v.toLowerCase().includes(kw)))
        const sort = query.sort ?? 'submittedAt'
        const dir = (query.order ?? (sort === 'name' ? 'asc' : 'desc')) === 'asc' ? 1 : -1
        const sorted = [...filtered].sort((x, y) => {
          if (sort === 'name') return dir * x.applicant.name.localeCompare(y.applicant.name)
          if (sort === 'aiScore') {
            // 점수가 없는 지원서(채점 전 · 실패)는 늘 맨 뒤
            const sx = x.scoring.status === 'DONE' ? x.scoring.totalScore : null
            const sy = y.scoring.status === 'DONE' ? y.scoring.totalScore : null
            if (sx === null || sy === null) return sx === sy ? y.submittedAt.localeCompare(x.submittedAt) : sx === null ? 1 : -1
            return dir * (sx - sy) || y.submittedAt.localeCompare(x.submittedAt)
          }
          return dir * x.submittedAt.localeCompare(y.submittedAt)
        })
        const page = paginate(
          sorted.map((a) => toRow(a, stage)),
          { pageSize: query.pageSize ?? 10, page: query.page },
        )
        return { ...page, summary: summarize(all, stage), lock: (round.locks ?? { DOCUMENT: UNLOCKED, INTERVIEW: UNLOCKED })[stage], criteriaVersion: round.criteria.version }
      }),

    getApplication: (aid) => respond(() => toDetail(find(aid))),

    deleteApplication: (aid, reason) =>
      respond(() => {
        const actor = requireActor(ctx)
        const a = find(aid)
        invalid(reason.trim() ? {} : { reason: '삭제 사유를 입력해 주세요.' })
        if (a.registered) throw new AdminRepoError('CONFLICT', '회원으로 등록한 지원자의 지원서는 삭제할 수 없습니다.')
        const at = isoNow(ctx)
        update(aid, (x) => log({ ...x, deleted: { by: actor, at, reason: reason.trim() } }, { action: '삭제', before: null, after: reason.trim(), actorName: actor.name, at }))
      }),

    saveReview: (aid, { memo, manualScore }) =>
      respond(() => {
        const actor = requireActor(ctx)
        find(aid)
        const fields: Record<string, string> = {}
        if (memo.length > MEMO_MAX) fields.memo = `${MEMO_MAX.toLocaleString()}자 이내로 입력해 주세요.`
        if (manualScore !== null && !(Number.isInteger(manualScore) && manualScore >= 0 && manualScore <= 100)) fields.manualScore = '0부터 100 사이의 숫자를 입력해 주세요.'
        invalid(fields)
        const at = isoNow(ctx)
        update(aid, (x) => {
          const mine = { reviewerId: actor.kind === 'admin' ? actor.id : actor.name, reviewerName: actor.name, memo: memo.trim(), manualScore, updatedAt: at }
          const has = x.reviews.some((r) => r.reviewerId === mine.reviewerId)
          const reviews = has ? x.reviews.map((r) => (r.reviewerId === mine.reviewerId ? mine : r)) : [...x.reviews, mine]
          return log({ ...x, reviews }, { action: has ? '운영진 의견 수정' : '운영진 의견', before: null, after: manualScore === null ? null : `점수 ${manualScore}점`, actorName: actor.name, at })
        })
        return { aid, updatedAt: at }
      }),

    changeResults: (rid, stage, changes) =>
      respond(() => {
        const actor = requireActor(ctx)
        const round = findRound(rid)
        if (changes.length > RESULT_BATCH_MAX) invalid({ changes: `한 번에 ${RESULT_BATCH_MAX}건까지 바꿀 수 있습니다.` })
        if (round.locks?.[stage]?.locked) throw new AdminRepoError('CONFLICT', `${STAGE_LABEL[stage]} 결과를 확정해 바꿀 수 없습니다. 먼저 확정을 해제해 주세요.`)
        const at = isoNow(ctx)
        const updated: string[] = []
        const skipped: { aid: string; reason: 'RESULT_FIXED' | 'NOT_ELIGIBLE' | 'NOT_FOUND' }[] = []
        for (const c of changes) {
          const a = state().applications.find((x) => x.aid === c.aid && x.rid === rid)
          const reason = a ? resultSkip(a, stage) : 'NOT_FOUND'
          if (reason || !a) {
            skipped.push({ aid: c.aid, reason: reason ?? 'NOT_FOUND' })
            continue
          }
          updated.push(a.aid)
          if (a.stages[stage].result === c.result) continue
          update(a.aid, (x) => {
            let next: Application = { ...x, stages: { ...x.stages, [stage]: { ...x.stages[stage], result: c.result } } }
            // 서류 합격을 거두면 면접 결과 · 일정도 비운다 (면접은 서류 합격자만)
            if (stage === 'DOCUMENT' && c.result !== 'PASS' && !x.stages.INTERVIEW.resultFixed) next = { ...next, stages: { ...next.stages, INTERVIEW: { ...next.stages.INTERVIEW, result: 'PENDING' } }, interview: null }
            return log(next, { action: '결과 변경', before: stageResultLabel(stage, x.stages[stage].result), after: stageResultLabel(stage, c.result), actorName: actor.name, at })
          })
        }
        return { updated, skipped, summary: summarize(live(rid), stage) }
      }),

    setStageLock: (rid, stage, { locked, reason }) =>
      respond(() => {
        const actor = requireActor(ctx)
        const round = findRound(rid)
        if (!locked && !reason?.trim()) invalid({ reason: '해제 사유를 입력해 주세요.' })
        if (locked) {
          const s = summarize(live(rid), stage)
          if (s.pending > 0) throw new AdminRepoError('CONFLICT', `결과가 미정인 지원자가 ${s.pending}명 남아 있습니다. 모두 정한 뒤 확정해 주세요.`)
        }
        const at = isoNow(ctx)
        const next = locked ? { locked: true, lockedAt: at, lockedBy: actor.name } : { ...UNLOCKED }
        set((s) => ({ ...s, rounds: s.rounds.map((r) => (r.recruitment.rid === rid ? { ...r, locks: { ...(r.locks ?? { DOCUMENT: UNLOCKED, INTERVIEW: UNLOCKED }), [stage]: next } } : r)) }))
        // 해제 사유 · 운영진은 이력에 (그 전형의 지원서마다)
        const label = `${STAGE_LABEL[stage]} 결과`
        for (const a of live(rid)) update(a.aid, (x) => log(x, { action: `${label} ${locked ? '확정' : '확정 해제'}`, before: null, after: locked ? null : reason!.trim(), actorName: actor.name, at }))
        void round
        return { stage, locked, lockedAt: next.lockedAt, lockedBy: next.lockedBy }
      }),

    setInterview: (aid, input) =>
      respond(() => {
        const actor = requireActor(ctx)
        const a = find(aid)
        const admins = ctx.store
          .get('users')
          .users.filter((u) => u.role === 'ADMIN' && u.isActive)
          .map((u) => u.id)
        invalid(validateInterview(input, admins))
        if (a.stages.DOCUMENT.result !== 'PASS') throw new AdminRepoError('CONFLICT', '서류 합격자만 면접 일정을 정할 수 있습니다.')
        if (a.stages.INTERVIEW.resultFixed) throw new AdminRepoError('CONFLICT', '면접 결과 메일을 보내 일정을 바꿀 수 없습니다.')
        const durationMin = input.durationMin ?? INTERVIEW_DEFAULT_MIN
        const next = { startAt: input.startAt, durationMin, location: input.location.trim(), interviewers: [...input.interviewers] }
        const busy = interviewConflicts(next, live(a.rid), aid)
        if (busy.length) {
          const names = ctx.store
            .get('users')
            .users.filter((u) => busy.includes(u.id))
            .map((u) => u.name)
          throw new AdminRepoError('CONFLICT', '면접관의 다른 면접과 시간이 겹칩니다.', { fields: { interviewers: `${names.join(', ')}의 다른 면접과 시간이 겹칩니다. 시간이나 면접관을 바꿔 주세요.` } })
        }
        const changedAfterMail = !!a.interview && a.stages.DOCUMENT.mailStatus === 'SENT' && (a.interview.startAt !== next.startAt || a.interview.location !== next.location)
        const at = isoNow(ctx)
        update(aid, (x) => log({ ...x, interview: next }, { action: '면접 일정', before: x.interview ? formatDateTimeLong(x.interview.startAt) : null, after: x.interview ? formatDateTimeLong(next.startAt) : [formatDateTimeLong(next.startAt), `${durationMin}분`, next.location].filter(Boolean).join(', '), actorName: actor.name, at }))
        return { aid, interviewAt: next.startAt, noticeRequired: changedAfterMail }
      }),

    rescoreApplication: (aid) =>
      respond(() => {
        const actor = requireActor(ctx)
        const a = find(aid)
        const round = findRound(a.rid)
        if (a.scoring.status === 'RUNNING' || a.scoring.status === 'PENDING') throw new AdminRepoError('CONFLICT', '채점 중입니다. 끝난 뒤 다시 채점할 수 있습니다.')
        if (round.locks?.DOCUMENT?.locked) throw new AdminRepoError('CONFLICT', '서류 결과를 확정해 다시 채점할 수 없습니다.')
        if (round.criteria.version === 0) throw new AdminRepoError('CONFLICT', '평가 기준을 먼저 저장해 주세요.')
        const at = isoNow(ctx)
        const version = round.criteria.version
        update(aid, (x) => log({ ...x, scoring: { ...x.scoring, status: 'RUNNING', criteriaVersion: version, stateAt: at, failReason: null } }, { action: '다시 채점 요청', before: null, after: null, actorName: actor.name, at }))
        setTimeout(() => finishScoring(aid, version), SCORING_SIM_MS)
        return { aid, scoringStatus: 'RUNNING' as const, criteriaVersion: version }
      }),

    updateApplicantEmail: (aid, email) =>
      respond(() => {
        const actor = requireActor(ctx)
        const a = find(aid)
        const next = email.trim().toLowerCase()
        invalid(isEmail(next) ? {} : { email: '이메일 형식을 확인해 주세요. 예: name@example.com' })
        if (live(a.rid).some((x) => x.aid !== aid && x.applicant.email.trim().toLowerCase() === next)) throw new AdminRepoError('CONFLICT', '다른 지원자가 사용 중인 이메일입니다.', { fields: { email: '다른 지원자가 사용 중인 이메일입니다.' } })
        const at = isoNow(ctx)
        update(aid, (x) => log({ ...x, applicant: { ...x.applicant, email: next } }, { action: '이메일 수정', before: maskEmail(x.applicant.email), after: maskEmail(next), actorName: actor.name, at }))
        return { aid, email: next, updatedAt: at }
      }),

    registerMembers: (rid, aids) =>
      respond(() => {
        const actor = requireActor(ctx)
        const round = findRound(rid)
        if (!locksOf(rid).INTERVIEW.locked) throw new AdminRepoError('CONFLICT', '면접 결과를 먼저 확정해 주세요.', { detail: { code: 'STAGE_NOT_CONFIRMED' } })
        const cohort = round.recruitment.cohort
        const isFinal = (a: Application) => a.stages.DOCUMENT.result === 'PASS' && a.stages.INTERVIEW.result === 'PASS'
        const order = aids === 'ALL_FINAL_PASS' ? live(rid).filter(isFinal).map((a) => a.aid) : [...new Set(aids)]
        const items: RegisterResponse['items'] = []
        const targets: Application[] = []
        for (const aid of order) {
          const a = live(rid).find((x) => x.aid === aid)
          if (!a) items.push({ aid, status: 'FAILED', userId: null, reason: '지원서를 찾을 수 없습니다.' })
          else if (!isFinal(a)) items.push({ aid, status: 'FAILED', userId: null, reason: '최종 합격자가 아닙니다.' })
          else targets.push(a)
        }
        // 회원 만들기 · 초대 메일 · 같은 학번 · 이메일 제외는 사용자 구역 함수가 (AUTH-010 과 같은 규칙)
        const r = bulkRegisterUsers(ctx.store, {
          people: targets.map((a) => ({ key: a.aid, name: a.applicant.name, studentId: a.applicant.studentId, email: a.applicant.email, department: a.applicant.major })),
          cohort,
          actor,
          now: ctx.now(),
        })
        for (const x of r.registered) items.push({ aid: x.key, status: x.mail === 'sent' ? 'CREATED' : 'INVITATION_FAILED', userId: x.userId, reason: x.mail === 'sent' ? null : '초대 메일을 보내지 못했습니다. 사용자 화면에서 다시 보내 주세요.' })
        for (const x of r.skipped) items.push({ aid: x.key, status: 'ALREADY_MEMBER', userId: x.userId, reason: '같은 학번 또는 이메일의 회원이 이미 있습니다.' })
        for (const x of r.failed) items.push({ aid: x.key, status: 'FAILED', userId: null, reason: x.reason })
        items.sort((x, y) => order.indexOf(x.aid) - order.indexOf(y.aid))

        const at = isoNow(ctx)
        const after = { CREATED: `${cohort}기 일반 회원, 초대 메일 발송 완료`, INVITATION_FAILED: `${cohort}기 일반 회원, 초대 메일 발송 실패`, ALREADY_MEMBER: '같은 학번이나 이메일의 회원이 이미 있음' } as const
        for (const i of items) {
          if (i.status === 'FAILED') continue
          update(i.aid, (x) => (x.registered ? x : log({ ...x, registered: true }, { action: '회원 등록', before: null, after: after[i.status as keyof typeof after], actorName: actor.name, at })))
        }
        const count = (s: string) => items.filter((i) => i.status === s).length
        return { cohort, counts: { created: count('CREATED'), alreadyMember: count('ALREADY_MEMBER'), invitationFailed: count('INVITATION_FAILED'), failed: count('FAILED') }, items }
      }),
  }
}
