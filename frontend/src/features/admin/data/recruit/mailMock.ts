import { AdminRepoError } from '../common/errors'
import { newId } from '../common/list'
import { isoNow, requireActor, respond, type MockContext } from '../common/mockContext'
import type { RecruitRepository } from './repository'
import { kstDateTime, kstDay } from './rules'
import type { Application, HistoryEntry, Stage } from './applications'
import {
  DAILY_LIMIT,
  jobView,
  MAIL_ERROR_SHORT,
  MAIL_TEMPLATE_KEYS,
  MAIL_VARIABLES,
  mailExclusion,
  maskEmail,
  renderMail,
  RESULT_STAGE,
  simulateMail,
  STAGE_MAIL_LABEL,
  templateFor,
  validateTemplate,
  type MailJobRecord,
  type MailPreview,
  type MailSendInput,
  type MailTemplateKey,
  type MailValues,
  type ResendSkip,
} from './mail'
import type { RecruitState } from './types'

/** 발송 흉내의 빠르기 (밀리초): 한 사람 보내는 데 걸리는 시간 */
export const MAIL_SIM_MS = 150

type MailMethods = Pick<RecruitRepository, 'listMailTemplates' | 'saveMailTemplate' | 'sendMailTemplateTest' | 'previewResultMails' | 'sendResultMails' | 'getMailJob' | 'resendMailJob'>

/**
 * 결과 메일 예시 저장소 (API-RCT-022~026 · 034). 실제로 메일을 보내지 않는다.
 * 발송은 저장소 안에서 한 사람씩 이어서 처리하므로 화면(팝업)을 닫아도 끝까지 간다. 성공하면 그 전형 결과가 고정된다 (API-RCT-029).
 */
export function createMockMailMethods(ctx: MockContext): MailMethods {
  const state = () => ctx.store.get('recruit')
  const set = (fn: (s: RecruitState) => RecruitState) => ctx.store.set('recruit', fn)
  const findRound = (rid: string) => {
    const r = state().rounds.find((x) => x.recruitment.rid === rid)
    if (!r) throw new AdminRepoError('NOT_FOUND', '모집 회차를 찾을 수 없습니다.')
    return r
  }
  const findTemplate = (key: string) => {
    const t = state().mailTemplates.find((x) => x.key === key)
    if (!t) throw new AdminRepoError('NOT_FOUND', '템플릿을 찾을 수 없습니다.')
    return t
  }
  const findJob = (jobId: string) => {
    const j = state().mailJobs.find((x) => x.jobId === jobId)
    if (!j) throw new AdminRepoError('NOT_FOUND', '발송 작업을 찾을 수 없습니다.')
    return j
  }
  const updateJob = (jobId: string, fn: (j: MailJobRecord) => MailJobRecord) => set((s) => ({ ...s, mailJobs: s.mailJobs.map((j) => (j.jobId === jobId ? fn(j) : j)) }))
  const updateApp = (aid: string, fn: (a: Application) => Application) => set((s) => ({ ...s, applications: s.applications.map((a) => (a.aid === aid ? fn(a) : a)) }))
  const log = (a: Application, entry: HistoryEntry): Application => ({ ...a, history: [entry, ...a.history] })

  const valuesOf = (a: Application): MailValues => {
    const round = findRound(a.rid)
    return {
      name: a.applicant.name,
      major: a.applicant.major,
      email: a.applicant.email,
      cohort: `${round.recruitment.cohort}기`,
      appliedAt: kstDay(a.submittedAt),
      interviewAt: a.interview ? kstDateTime(a.interview.startAt) : '',
      interviewLocation: a.interview?.location ?? '',
    }
  }

  /** 미리보기 · 발송이 같이 쓰는 대상 고르기 (API-RCT-024) */
  const plan = (rid: string, { stage: mailStage, targets }: MailSendInput) => {
    const round = findRound(rid)
    const stage: Stage = RESULT_STAGE[mailStage]
    if (!round.locks[stage].locked) throw new AdminRepoError('CONFLICT', '전형 결과를 먼저 확정해 주세요.', { detail: { code: 'STAGE_NOT_CONFIRMED' } })
    const all = state().applications.filter((a) => a.rid === rid)
    const picked =
      targets === 'ALL'
        ? all.filter((a) => !a.deleted && (stage === 'DOCUMENT' || a.stages.DOCUMENT.result === 'PASS'))
        : targets.map((aid) => all.find((a) => a.aid === aid) ?? null)
    const send: { a: Application; key: MailTemplateKey }[] = []
    const excluded: MailPreview['excluded'] = []
    picked.forEach((a, i) => {
      if (!a) return excluded.push({ aid: (targets as string[])[i], reason: 'DELETED', name: '' })
      const reason = mailExclusion(a, stage)
      if (reason) return excluded.push({ aid: a.aid, reason, name: a.applicant.name })
      send.push({ a, key: templateFor(stage, a.stages[stage].result)! })
    })
    // 최종 합격 메일은 회원 등록을 마친 사람에게만 (API-RCT-024 · 027)
    if (mailStage === 'FINAL' && send.some((x) => x.key === 'FINAL_PASS' && !x.a.registered)) {
      throw new AdminRepoError('CONFLICT', '최종 합격자를 회원으로 먼저 등록해 주세요.', { detail: { code: 'MEMBERS_NOT_REGISTERED' } })
    }
    return { stage, send, excluded }
  }

  /** 한 사람씩 처리 (Cloud Tasks 흉내). 남은 사람이 없으면 멈춘다 */
  const tick = (jobId: string) => {
    const job = state().mailJobs.find((j) => j.jobId === jobId)
    const item = job?.items.find((i) => i.state === 'QUEUED')
    if (!job || !item) return
    const a = state().applications.find((x) => x.aid === item.aid)
    const tries = item.tries + 1
    const error = !a || a.deleted ? 'SEND_FAILED' : simulateMail(a.applicant.email, tries)
    updateJob(jobId, (j) => ({ ...j, items: j.items.map((i) => (i.aid === item.aid ? { ...i, state: error ? 'FAILED' : 'SENT', error, tries } : i)) }))
    if (a && !a.deleted) {
      const at = isoNow(ctx)
      const label = STAGE_MAIL_LABEL[job.stage]
      const version = job.templates[item.templateKey]?.version ?? 0
      updateApp(a.aid, (x) =>
        log(
          {
            ...x,
            // 이미 성공한 전형은 그대로 (같은 사람이 두 작업에 들어간 경우)
            stages: x.stages[job.stage].mailStatus === 'SENT' ? x.stages : { ...x.stages, [job.stage]: { ...x.stages[job.stage], mailStatus: error ? 'FAILED' : 'SENT', resultFixed: !error } },
          },
          { action: '결과 메일', before: null, after: error ? `${label} 발송 실패 (${MAIL_ERROR_SHORT[error]})` : `${label} 발송 완료 (${maskEmail(x.applicant.email)} · 템플릿 v${version})`, actorName: '시스템', at },
        ),
      )
    }
    setTimeout(() => tick(jobId), MAIL_SIM_MS)
  }

  return {
    listMailTemplates: () => respond(() => ({ templates: MAIL_TEMPLATE_KEYS.map(findTemplate), variables: [...MAIL_VARIABLES] })),

    saveMailTemplate: (key, input) =>
      respond(() => {
        requireActor(ctx)
        const t = findTemplate(key)
        const errors = validateTemplate(t.key, input)
        if (Object.keys(errors).length) throw new AdminRepoError('VALIDATION', Object.values(errors).find((m) => m.startsWith('사용할 수 없는')) ?? '입력한 내용을 확인해 주세요.', { fields: errors })
        const version = t.version + 1
        set((s) => ({ ...s, mailTemplates: s.mailTemplates.map((x) => (x.key === key ? { ...x, subject: input.subject, bodyMarkdown: input.bodyMarkdown, version, updatedAt: isoNow(ctx) } : x)) }))
        return { key: t.key, version }
      }),

    sendMailTemplateTest: (key) =>
      respond(() => {
        const actor = requireActor(ctx)
        findTemplate(key)
        const me = actor.kind === 'admin' ? ctx.store.get('users').users.find((u) => u.id === actor.id) : undefined
        if (!me) throw new AdminRepoError('FORBIDDEN', '운영진 계정으로만 보낼 수 있습니다.')
        return { sentTo: maskEmail(me.email), sentAt: isoNow(ctx) }
      }),

    previewResultMails: (rid, input) =>
      respond(() => {
        const { send, excluded } = plan(rid, input)
        const counts: MailPreview['counts'] = {}
        const previews: MailPreview['previews'] = []
        for (const { a, key } of send) {
          counts[key] = (counts[key] ?? 0) + 1
          if (previews.some((p) => p.templateKey === key)) continue
          const t = findTemplate(key)
          const values = valuesOf(a)
          previews.push({ templateKey: key, subject: renderMail(t.subject, values), body: renderMail(t.bodyMarkdown, values), sampleName: a.applicant.name })
        }
        previews.sort((x, y) => MAIL_TEMPLATE_KEYS.indexOf(x.templateKey) - MAIL_TEMPLATE_KEYS.indexOf(y.templateKey))
        return { counts, excluded, previews, quotaWarning: send.length > DAILY_LIMIT ? { total: send.length, dailyLimit: DAILY_LIMIT } : null }
      }),

    sendResultMails: (rid, input) =>
      respond(() => {
        const actor = requireActor(ctx)
        const { stage, send, excluded } = plan(rid, input)
        if (send.length === 0) throw new AdminRepoError('CONFLICT', '보낼 대상이 없습니다.')
        const keys = [...new Set(send.map((x) => x.key))]
        const job: MailJobRecord = {
          jobId: newId('mj'),
          rid,
          stage,
          templates: Object.fromEntries(keys.map((k) => [k, (({ subject, bodyMarkdown, version }) => ({ subject, bodyMarkdown, version }))(findTemplate(k))])),
          attempt: 1,
          createdAt: isoNow(ctx),
          createdBy: actor.name,
          items: send.map(({ a, key }) => ({ aid: a.aid, name: a.applicant.name, templateKey: key, state: 'QUEUED', error: null, tries: 0 })),
        }
        set((s) => ({ ...s, mailJobs: [...s.mailJobs, job] }))
        setTimeout(() => tick(job.jobId), MAIL_SIM_MS)
        return { jobId: job.jobId, total: send.length, excluded: excluded.length }
      }),

    getMailJob: (jobId) => respond(() => jobView(findJob(jobId))),

    resendMailJob: (jobId, aids) =>
      respond(() => {
        requireActor(ctx)
        const job = findJob(jobId)
        const wanted = aids ?? job.items.filter((i) => i.state === 'FAILED').map((i) => i.aid)
        const skipped: { aid: string; reason: ResendSkip }[] = []
        const requeue = new Set<string>()
        for (const aid of wanted) {
          const item = job.items.find((i) => i.aid === aid)
          const a = state().applications.find((x) => x.aid === aid)
          if (!item) skipped.push({ aid, reason: 'NOT_IN_JOB' })
          else if (!a || a.deleted) skipped.push({ aid, reason: 'DELETED' })
          else if (item.state === 'SENT') skipped.push({ aid, reason: 'ALREADY_SENT' })
          else if (item.state === 'FAILED') requeue.add(aid)
        }
        const running = job.items.some((i) => i.state === 'QUEUED')
        const attempt = requeue.size ? job.attempt + 1 : job.attempt
        if (requeue.size) {
          updateJob(jobId, (j) => ({ ...j, attempt, items: j.items.map((i) => (requeue.has(i.aid) ? { ...i, state: 'QUEUED', error: null } : i)) }))
          // 이미 돌고 있으면 그 줄이 이어서 처리한다
          if (!running) setTimeout(() => tick(jobId), MAIL_SIM_MS)
        }
        return { jobId, attempt, requeued: requeue.size, skipped }
      }),
  }
}
