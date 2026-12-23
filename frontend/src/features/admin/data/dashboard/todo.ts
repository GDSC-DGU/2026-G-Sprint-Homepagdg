import { daysUntil, koreanDay, kstToday } from '@/lib/date'
import { adminPath } from '../../screens'
import { isAdminRepoError } from '../common/errors'
import type { IsoTime } from '../common/types'
import type { ApplicationRow, ResultSummary, Stage } from '../recruit/applications'
import type { RecruitRepository } from '../recruit/repository'
import { publishBlock, type Recruitment, type RoundCriteria, type RoundForm } from '../recruit/rounds'
import type { UsersRepository } from '../users/repository'

/**
 * 대시보드 '지금 할 일' (2026-12-23 새 디자인). 새 API 없이, 이미 있는 목록에서 '다음에 할 일'을 계산한다:
 * 모집 회차(006) · 지원폼(009) · 평가 기준(012) · 지원서 목록(015) · 사용자 목록(AUTH-008).
 * 회차마다 순서대로 하나만 낸다. 준비: 질문 → 평가 기준 → 게시 → 예약 / 심사: 서류 결과 → 확정 → 면접 일정 → 서류 메일 → 면접 결과 → 확정 → 최종 메일.
 * 문장은 여기에만 있다 (테스트: todo.test.ts).
 */
export interface AdminTodo {
  id: string
  title: string
  detail: string
  /** 버튼 글자 */
  action: string
  to: string
}

/** 한 전형의 지원서: 결과 수 · 확정 여부 · 줄 목록 */
export interface StageSnapshot {
  summary: ResultSummary
  locked: boolean
  rows: readonly Pick<ApplicationRow, 'result' | 'interviewAt' | 'mailStatus'>[]
}

const kstClock = (iso: IsoTime) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(11, 16)
const withRid = (path: string, rid: string, more = '') => `${path}?rid=${encodeURIComponent(rid)}${more}`

/** 지원 기간이 끝난 회차 (직접 마감 포함) */
export const isFinished = (r: Pick<Recruitment, 'applyState'>) => r.applyState === 'ENDED' || r.applyState === 'CLOSED_MANUALLY'

/** 준비 중인 회차: 모집을 열기까지 남은 첫 단계. 다 되었으면 null */
export function prepareTodo(round: Recruitment, form: RoundForm, criteria: RoundCriteria, now: number): AdminTodo | null {
  const k = `${round.cohort}기`
  const make = (title: string, detail: string, action: string, path: string): AdminTodo => ({ id: `round-${round.rid}`, title, detail, action, to: withRid(path, round.rid) })
  if (round.status === 'DRAFT' && now > Date.parse(round.applyEndAt)) return make(`${k} 모집 기간을 다시 정해 주세요`, '지원 마감이 지났습니다.', '모집 기간 수정하러 가기', adminPath.recruitRounds)
  if (form.version === 0 || form.questions.length === 0) return make(`${k} 지원서 질문을 작성해 주세요`, '지원자에게 물어볼 질문을 추가하면 됩니다.', '질문 작성하러 가기', adminPath.recruitForm)
  if (publishBlock(criteria, form.questions)) {
    return criteria.version === 0
      ? make(`${k} 평가 기준을 정해 주세요`, '평가 기준을 저장해야 지원서를 게시할 수 있습니다.', '평가 기준 정하러 가기', adminPath.recruitCriteria)
      : make(`${k} 평가 기준을 수정해 주세요`, '채점하던 질문이 삭제되었습니다.', '평가 기준 수정하러 가기', adminPath.recruitCriteria)
  }
  const days = daysUntil(kstToday(new Date(round.applyStartAt)), kstToday(new Date(now)))
  const left = days > 0 ? ` 모집 시작까지 ${days}일 남았습니다.` : ''
  if (form.status !== 'PUBLISHED') {
    if (form.publishedVersion === null) return make(`${k} 지원서를 게시해 주세요`, `게시한 뒤 모집을 예약할 수 있습니다.${left}`, '질문 게시하러 가기', adminPath.recruitForm)
    return make(`수정한 ${k} 질문을 게시해 주세요`, round.applyState === 'OPEN' ? '지원자에게는 전에 게시한 질문이 표시되고 있습니다.' : `게시하지 않으면 전에 게시한 질문으로 모집이 시작됩니다.${left}`, '질문 게시하러 가기', adminPath.recruitForm)
  }
  if (round.status === 'DRAFT') {
    const start = now < Date.parse(round.applyStartAt) ? `예약하면 ${koreanDay(kstToday(new Date(round.applyStartAt)))} ${kstClock(round.applyStartAt)}에 자동으로 시작됩니다.` : '시작 시각이 지나서 예약하면 바로 시작됩니다.'
    return make(`${k} 모집을 예약해 주세요`, start, '모집 예약하러 가기', adminPath.recruitRounds)
  }
  return null
}

/** 마감한 회차: 심사의 다음 단계. 보내지 못한 메일이 있으면 따로 한 줄 더 */
export function reviewTodos(round: Pick<Recruitment, 'rid' | 'cohort'>, doc: StageSnapshot, interview: StageSnapshot, now: number): AdminTodo[] {
  const k = `${round.cohort}기`
  const make = (stage: Stage, title: string, detail: string, action: string, { id = 'review', result }: { id?: string; result?: 'pending' } = {}): AdminTodo => ({
    id: `${id}-${round.rid}`,
    title: `${k} ${title}`,
    detail,
    action,
    to: withRid(adminPath.applicants, round.rid, `${stage === 'INTERVIEW' ? '&stage=interview' : ''}${result ? `&result=${result}` : ''}`),
  })
  if (doc.summary.total === 0) return []
  if (doc.summary.pending > 0) {
    const { total, pending } = doc.summary
    const detail = pending === total ? '아직 정한 결과가 없습니다.' : `${total}명 중 ${total - pending}명을 정했습니다.`
    return [make('DOCUMENT', `지원자 ${pending}명의 서류 결과를 정해 주세요`, detail, `미정 ${pending}명 보기`, { result: 'pending' })]
  }
  if (!doc.locked) return [make('DOCUMENT', '서류 결과를 확정해 주세요', '모든 지원자의 결과를 정했습니다.', '서류 결과 확정하러 가기')]

  const count = (s: StageSnapshot, test: (r: StageSnapshot['rows'][number]) => boolean) => s.rows.filter(test).length
  const next = (): AdminTodo | null => {
    const noDate = count(interview, (r) => r.result === 'PENDING' && !r.interviewAt)
    if (noDate) return make('INTERVIEW', '면접 일정을 정해 주세요', `서류 합격자 ${noDate}명의 일정이 없습니다.`, '면접 일정 정하러 가기', { result: 'pending' })
    const docMail = count(doc, (r) => r.mailStatus === 'NOT_SENT')
    if (docMail) return make('DOCUMENT', '서류 결과 메일을 보내 주세요', `지원자 ${docMail}명에게 아직 보내지 않았습니다.`, '결과 메일 보내러 가기')
    // 아직 면접을 보지 않은 사람은 기다리면 되므로 할 일이 아니다
    const met = count(interview, (r) => r.result === 'PENDING' && Date.parse(r.interviewAt!) < now)
    if (met) return make('INTERVIEW', '면접 결과를 정해 주세요', `면접을 마친 지원자 ${met}명이 미정입니다.`, '면접 결과 정하러 가기', { result: 'pending' })
    if (interview.summary.pending > 0 || interview.summary.total === 0) return null
    if (!interview.locked) return make('INTERVIEW', '면접 결과를 확정해 주세요', '모든 면접 결과를 정했습니다.', '면접 결과 확정하러 가기')
    const finalMail = count(interview, (r) => r.mailStatus === 'NOT_SENT')
    if (finalMail) return make('INTERVIEW', '최종 결과 메일을 보내 주세요', `지원자 ${finalMail}명에게 아직 보내지 않았습니다. 합격자를 회원으로 등록한 뒤 보낼 수 있습니다.`, '결과 메일 보내러 가기')
    return null
  }
  const failedOf = (s: StageSnapshot) => count(s, (r) => r.mailStatus === 'FAILED')
  const stage: Stage = failedOf(interview) ? 'INTERVIEW' : 'DOCUMENT'
  const failed = failedOf(stage === 'INTERVIEW' ? interview : doc)
  return [next(), failed ? make(stage, `지원자 ${failed}명에게 결과 메일을 다시 보내 주세요`, '메일을 보내지 못했습니다. 이메일 주소를 확인해 주세요.', '지원자 보기', { id: 'mail' }) : null].filter((x) => x !== null)
}

/** 초대 링크로 Google 계정을 아직 연결하지 않은 사람. 목록 API 가 링크 만료 · 발송 실패를 알려 주지 않아 수만 센다 */
export function linkTodo(pendingLinks: number): AdminTodo | null {
  if (!pendingLinks) return null
  return {
    id: 'links',
    title: `Google 계정을 연결하지 않은 사용자 ${pendingLinks}명을 확인해 주세요`,
    detail: '초대 링크는 72시간 동안만 사용할 수 있습니다. 만료되었으면 초대 메일을 다시 보내 주세요.',
    action: '사용자 보기',
    to: `${adminPath.users}?link=pending`,
  }
}

/** 아직 서버에 없는 기능(NOT_READY)은 할 일이 없는 것으로 친다. 다른 실패는 그대로 알린다 */
async function ready<T>(run: Promise<T>): Promise<T | null> {
  try {
    return await run
  } catch (e) {
    if (isAdminRepoError(e) && e.code === 'NOT_READY') return null
    throw e
  }
}

const PAGE = 100

async function stageOf(repo: RecruitRepository, rid: string, stage: Stage): Promise<StageSnapshot> {
  const first = await repo.listApplications(rid, { stage, page: 1, pageSize: PAGE })
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => repo.listApplications(rid, { stage, page: i + 2, pageSize: PAGE })))
  return { summary: first.summary, locked: first.lock.locked, rows: [first, ...rest].flatMap((p) => p.items) }
}

async function roundTodos(repo: RecruitRepository, round: Recruitment, now: number): Promise<AdminTodo[]> {
  if (!isFinished(round)) {
    const [form, criteria] = await Promise.all([repo.getRoundForm(round.rid), repo.getRoundCriteria(round.rid)])
    const t = prepareTodo(round, form, criteria, now)
    return t ? [t] : []
  }
  if (!round.applicationCount) return []
  const stages = await ready(Promise.all([stageOf(repo, round.rid, 'DOCUMENT'), stageOf(repo, round.rid, 'INTERVIEW')]))
  return stages ? reviewTodos(round, stages[0], stages[1], now) : []
}

/** 할 일 목록: 결과를 기다리는 회차 → 준비 중인 회차 → 초대. 맨 앞이 가장 급한 일이다 */
export async function loadTodos(repos: { recruit: RecruitRepository; users: UsersRepository }, now: number): Promise<AdminTodo[]> {
  const [rounds, users] = await Promise.all([repos.recruit.listRecruitments(), ready(repos.users.list({ page: 1, pageSize: 1 }))])
  const order = [...rounds.items].sort((a, b) => Number(isFinished(b)) - Number(isFinished(a)) || a.cohort - b.cohort)
  const lists = await Promise.all(order.map((r) => roundTodos(repos.recruit, r, now)))
  return [...lists.flat(), linkTodo(users?.pendingLinks ?? 0)].filter((x) => x !== null)
}
