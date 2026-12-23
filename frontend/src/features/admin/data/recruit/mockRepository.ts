import { AdminRepoError } from '../common/errors'
import { paginate } from '../common/list'
import { isoNow, requireActor, respond, type MockContext } from '../common/mockContext'
import type { RecruitRepository } from './repository'
import type { RecruitState } from './types'
import { createMockApplicationMethods } from './applicationsMock'
import { createMockMailMethods } from './mailMock'
import { applyStateOf, UNLOCKED, normalizeQuestions, publishBlock, ridOf, statusChangeBlock, validateCriteriaItems, validateQuestions, validateRecruitmentInput, type Recruitment, type RecruitmentInput, type RoundForm, type RoundRecord } from './rounds'

/**
 * 모집 예시 저장소 (store 의 recruit 칸, API-RCT). 회차 · 지원폼 · 평가 기준은 여기, 지원서는 applicationsMock.ts, 결과 메일은 mailMock.ts.
 * 채점 · 메일 발송은 흉내만 (진행 표시 → 결과). 실제 네트워크 요청 금지 (BRIEF).
 */
export function createMockRecruitRepository(ctx: MockContext): RecruitRepository {
  const state = () => ctx.store.get('recruit')
  const set = (fn: (s: RecruitState) => RecruitState) => ctx.store.set('recruit', fn)

  // ── 모집 회차 (API-RCT-006~013) ──
  const rounds = () => state().rounds
  const findRound = (rid: string) => {
    const r = rounds().find((x) => x.recruitment.rid === rid)
    if (!r) throw new AdminRepoError('NOT_FOUND', '모집 회차를 찾을 수 없습니다.')
    return r
  }
  const setRound = (rid: string, fn: (r: RoundRecord) => RoundRecord) => set((s) => ({ ...s, rounds: s.rounds.map((r) => (r.recruitment.rid === rid ? fn(r) : r)) }))
  /** 지원서 수 (삭제 제외) */
  const applicationsOf = (rid: string) => state().applications.filter((a) => a.rid === rid && !a.deleted).length
  /**
   * 기간이 되면 바뀌는 상태 (서버의 일일 작업 API-RCT-030 흉내): 게시 예약 → 시작 시각이 지나면 모집 중, 모집 중 → 마감 시각이 지나면 마감.
   * 지원 가능 판단(applyState)은 저장된 값이 아니라 매번 계산한다.
   */
  const effective = (r: RoundRecord['recruitment']): RoundRecord['recruitment'] => {
    const now = ctx.now()
    if (r.status === 'SCHEDULED' && now >= Date.parse(r.applyStartAt)) return effective({ ...r, status: 'OPEN' })
    if (r.status === 'OPEN' && now > Date.parse(r.applyEndAt)) return { ...r, status: 'CLOSED', closedManually: false }
    return r
  }
  const recruitmentOf = (r: RoundRecord): Recruitment => {
    const rec = effective(r.recruitment)
    return { ...rec, applyState: applyStateOf(rec, ctx.now()), applicationCount: applicationsOf(rec.rid) }
  }
  const roundForm = (r: RoundRecord): RoundForm => {
    const latest = r.formVersions.at(-1)
    if (!latest) return { version: 0, status: 'DRAFT', publishedVersion: r.publishedVersion, questions: [], updatedBy: null, updatedAt: null }
    return { version: latest.version, status: latest.version === r.publishedVersion ? 'PUBLISHED' : 'DRAFT', publishedVersion: r.publishedVersion, questions: latest.questions, updatedBy: latest.saved.by.name, updatedAt: latest.saved.at }
  }
  const invalid = (fields: Record<string, string>) => {
    if (Object.keys(fields).length) throw new AdminRepoError('VALIDATION', '입력한 내용을 확인해 주세요.', { fields })
  }
  const cleanInput = <T extends Partial<RecruitmentInput>>(input: T): T => ({ ...input, ...(input.title !== undefined && { title: input.title.trim() }), ...(input.noticeMarkdown !== undefined && { noticeMarkdown: input.noticeMarkdown.trim() }) })

  return {
    ...createMockApplicationMethods(ctx),
    ...createMockMailMethods(ctx),

    // ── 모집 회차 (API-RCT-006~008) ──
    listRecruitments: () =>
      respond(() => {
        const items = rounds()
          .map(recruitmentOf)
          .sort((a, b) => b.cohort - a.cohort)
        return paginate(items, { pageSize: 20 })
      }),

    createRecruitment: (input) =>
      respond(() => {
        const at = { by: requireActor(ctx), at: isoNow(ctx) }
        const clean = cleanInput(input)
        invalid(validateRecruitmentInput(clean))
        if (rounds().some((r) => r.recruitment.cohort === clean.cohort)) throw new AdminRepoError('CONFLICT', `이미 ${clean.cohort}기 회차가 있습니다.`, { fields: { cohort: `이미 ${clean.cohort}기 회차가 있습니다.` } })
        const record: RoundRecord = {
          recruitment: { ...clean, rid: ridOf(clean.cohort), status: 'DRAFT', closedManually: false, created: at, updated: null },
          formVersions: [],
          publishedVersion: null,
          criteria: { version: 0, items: [], updated: null },
          locks: { DOCUMENT: { ...UNLOCKED }, INTERVIEW: { ...UNLOCKED } },
        }
        set((s) => ({ ...s, rounds: [...s.rounds, record] }))
        return { rid: record.recruitment.rid, cohort: clean.cohort, status: 'DRAFT' as const }
      }),

    updateRecruitment: (rid, patch) =>
      respond(() => {
        const at = { by: requireActor(ctx), at: isoNow(ctx) }
        const round = findRound(rid)
        const { status, ...fields } = cleanInput(patch)
        invalid(validateRecruitmentInput(fields))
        const current = effective(round.recruitment)
        // 기간을 하나만 바꿀 때도 시작 < 마감
        const start = fields.applyStartAt ?? current.applyStartAt
        const end = fields.applyEndAt ?? current.applyEndAt
        if (Date.parse(end) <= Date.parse(start)) invalid({ applyEndAt: '시작 시각보다 늦은 날짜를 선택해 주세요.' })
        let next = { ...current, ...fields }
        if (fields.cohort !== undefined && fields.cohort !== current.cohort) {
          if (applicationsOf(current.rid) > 0) throw new AdminRepoError('CONFLICT', '접수된 지원서가 있어 기수를 바꿀 수 없습니다.')
          if (rounds().some((r) => r.recruitment.cohort === fields.cohort)) throw new AdminRepoError('CONFLICT', `이미 ${fields.cohort}기 회차가 있습니다.`, { fields: { cohort: `이미 ${fields.cohort}기 회차가 있습니다.` } })
          next = { ...next, rid: ridOf(fields.cohort) }
        }
        if (status && status !== current.status) {
          const block = statusChangeBlock(current, status, { formPublished: round.publishedVersion !== null, now: ctx.now(), newEndAt: fields.applyEndAt })
          if (block) throw new AdminRepoError('CONFLICT', block)
          next = { ...next, status, closedManually: status === 'CLOSED' }
          // 재개: 이미 시작했으면 모집 중, 아니면 게시 예약으로 (서버 일일 작업이 다시 바꾼다)
          if (status === 'OPEN' && ctx.now() < Date.parse(next.applyStartAt)) next = { ...next, status: 'SCHEDULED' }
        }
        setRound(rid, (r) => ({ ...r, recruitment: { ...next, updated: at } }))
        return recruitmentOf({ ...round, recruitment: { ...next, updated: at } })
      }),

    // ── 회차의 지원폼 · 평가 기준 (API-RCT-009~013) ──
    getRoundForm: (rid) => respond(() => roundForm(findRound(rid))),

    saveRoundForm: (rid, questions) =>
      respond(() => {
        const saved = { by: requireActor(ctx), at: isoNow(ctx) }
        const round = findRound(rid)
        invalid(validateQuestions(questions, { publish: false }))
        const version = Math.max(0, ...round.formVersions.map((v) => v.version)) + 1
        setRound(rid, (r) => ({ ...r, formVersions: [...r.formVersions, { version, questions: normalizeQuestions(questions), saved }] }))
        return { version, status: 'DRAFT' as const }
      }),

    publishRoundForm: (rid, version) =>
      respond(() => {
        const at = { by: requireActor(ctx), at: isoNow(ctx) }
        const round = findRound(rid)
        const target = round.formVersions.find((v) => v.version === version)
        if (!target) throw new AdminRepoError('NOT_FOUND', '게시할 질문을 찾을 수 없습니다. 먼저 저장해 주세요.')
        invalid(validateQuestions(target.questions, { publish: true }))
        const block = publishBlock(round.criteria, target.questions)
        if (block) throw new AdminRepoError('CONFLICT', block)
        setRound(rid, (r) => ({ ...r, publishedVersion: version, recruitment: { ...r.recruitment, updated: at } }))
        return { publishedVersion: version }
      }),

    getRoundCriteria: (rid) => respond(() => findRound(rid).criteria),

    saveRoundCriteria: (rid, items) =>
      respond(() => {
        const updated = { by: requireActor(ctx), at: isoNow(ctx) }
        const round = findRound(rid)
        // 없는 문항 참조: 가장 최근 지원폼 버전 기준
        invalid(validateCriteriaItems(items, roundForm(round).questions.map((q) => q.questionId)))
        const version = round.criteria.version + 1
        const clean = items.map((it) => ({ itemId: it.itemId, name: it.name.trim(), questionIds: [...it.questionIds], guide: it.guide.trim(), weight: Number(it.weight) }))
        setRound(rid, (r) => ({ ...r, criteria: { version, items: clean, updated } }))
        // 이전 버전으로 채점된 지원서 (재채점은 지원서마다 API-RCT-014)
        const needsRescore = state().applications.filter((a) => a.rid === rid && !a.deleted && a.scoring.status === 'DONE' && (a.scoring.criteriaVersion ?? 0) < version).length
        return { version, needsRescore }
      }),
  }
}
