import { koreanDay, kstToday } from '@/lib/date'
import { adminPath } from '../../screens'
import type { BadgeTone } from '../../ui/StatusBadge'
import { isAdminRepoError } from '../common/errors'
import type { IsoTime } from '../common/types'
import type { ApplicationList, ApplicationListQuery, ApplicationRow, ResultSummary, Stage, StageLock } from './applications'
import type { RecruitRepository } from './repository'
import { CRITERIA_WEIGHT_TOTAL, publishBlock, roundState, type Recruitment, type RoundCriteria, type RoundForm } from './rounds'

/**
 * 회차 하나가 어디까지 왔는지: 질문 → 평가 기준 → 게시 → 예약 → 접수 → 서류 → 면접 → 회원 등록.
 * 새 API 없이 이미 있는 목록(회차 006 · 질문 009 · 평가 기준 012 · 지원서 015)으로 계산한다. '다음에 할 일' 문장은 data/dashboard/todo.ts.
 */

/** 한 전형의 지원서 모두: 결과 수 · 확정한 때와 사람 · 줄 목록 (지원 최신순, 면접은 서류 합격자만) */
export interface StageSnapshot extends StageLock {
  summary: ResultSummary
  rows: readonly ApplicationRow[]
}

export interface RoundProgress {
  form: RoundForm
  criteria: RoundCriteria
  /** 지원자가 없거나 지원서 API 가 아직 없으면 null */
  document: StageSnapshot | null
  interview: StageSnapshot | null
}

/** 모집을 마친 회차 (직접 마감 · 예약 취소 포함) */
export const isFinished = (r: Pick<Recruitment, 'applyState'>) => r.applyState === 'ENDED' || r.applyState === 'CLOSED_MANUALLY'

const kstClock = (iso: IsoTime) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(11, 16)
/** 문장 안의 시각: '2월 20일(토) 00:00' */
export const koreanTime = (iso: IsoTime) => `${koreanDay(kstToday(new Date(iso)))} ${kstClock(iso)}`

/** 아직 서버에 없는 기능(NOT_READY)은 null 로 친다. 다른 실패는 그대로 알린다 */
export async function ready<T>(run: Promise<T>): Promise<T | null> {
  try {
    return await run
  } catch (e) {
    if (isAdminRepoError(e) && e.code === 'NOT_READY') return null
    throw e
  }
}

/** 한 번에 받을 수 있는 가장 많은 수 (API-RCT-015 pageSize) */
const PAGE = 100

/** 조건에 맞는 지원서를 모두 (쪽을 끝까지 넘겨서) */
export async function everyApplication(repo: RecruitRepository, rid: string, query: Omit<ApplicationListQuery, 'page' | 'pageSize'>): Promise<ApplicationList> {
  const first = await repo.listApplications(rid, { ...query, page: 1, pageSize: PAGE })
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => repo.listApplications(rid, { ...query, page: i + 2, pageSize: PAGE })))
  return { ...first, items: [first, ...rest].flatMap((p) => p.items) }
}

async function stageOf(repo: RecruitRepository, rid: string, stage: Stage): Promise<StageSnapshot> {
  const { summary, lock, items } = await everyApplication(repo, rid, { stage })
  return { ...lock, summary, rows: items }
}

export async function loadProgress(repo: RecruitRepository, round: Pick<Recruitment, 'rid' | 'applicationCount'>): Promise<RoundProgress> {
  const [form, criteria, stages] = await Promise.all([
    repo.getRoundForm(round.rid),
    repo.getRoundCriteria(round.rid),
    round.applicationCount > 0 ? ready(Promise.all([stageOf(repo, round.rid, 'DOCUMENT'), stageOf(repo, round.rid, 'INTERVIEW')])) : null,
  ])
  return { form, criteria, document: stages?.[0] ?? null, interview: stages?.[1] ?? null }
}

export type StepId = 'questions' | 'criteria' | 'publish' | 'reserve' | 'receive' | 'document' | 'interview' | 'register'

export interface RoundStep {
  id: StepId
  /** 모집 회차 화면의 이름 · 다른 화면 위 진행 줄의 짧은 이름 */
  title: string
  short: string
  done: boolean
  text: string
  /** 지금 단계일 때만 보이는 표시 */
  badge?: { label: string; tone: BadgeTone }
  /** 이 단계의 화면 */
  to: string
  /** 그 화면에서 볼 것이 있을 때 링크 글자 */
  link?: string
}

const at = (path: string, rid: string, more = '') => `${path}?rid=${encodeURIComponent(rid)}${more}`
const warn = (label: string) => ({ label, tone: 'warning' as const })
/** 아직 못 받은 결과 메일 (보내기 전 · 실패) */
const mailLeft = (s: StageSnapshot) => s.rows.filter((r) => r.mailStatus !== 'SENT').length
const noInterviewDate = (s: StageSnapshot) => s.rows.filter((r) => r.result === 'PENDING' && !r.interviewAt).length

/** 여덟 단계와 지금 단계(끝나지 않은 첫 단계). 더 할 일이 없는 회차면 current 는 -1 */
export function stepsOf(round: Recruitment, p: RoundProgress, now: number): { steps: RoundStep[]; current: number } {
  const { form, criteria, document: doc, interview } = p
  const state = roundState(round, now)
  const over = state === 'CLOSED'
  const start = koreanTime(round.applyStartAt)
  const end = koreanTime(round.applyEndAt)
  const asked = form.version > 0 && form.questions.length > 0
  const hasCriteria = criteria.version > 0 && criteria.items.length > 0
  const broken = hasCriteria && !over && publishBlock(criteria, form.questions) !== null
  const published = form.publishedVersion !== null
  const live = published && (over || form.status === 'PUBLISHED')
  const n = round.applicationCount
  /** 심사 단계인데 결과를 모를 때 */
  const waiting = !over ? '접수를 마감한 뒤 정합니다.' : n === 0 ? '접수된 지원서가 없습니다.' : '지원자 정보를 아직 불러올 수 없습니다.'

  const reserve = (): Pick<RoundStep, 'done' | 'text'> => {
    if (state === 'DRAFT') return { done: false, text: `예약하면 ${start}에 자동으로 시작됩니다.` }
    if (state === 'CANCELED') return { done: false, text: '예약을 취소했습니다.' }
    return { done: true, text: state === 'RESERVED' ? `${start} 시작으로 예약했습니다.` : `${start}에 시작했습니다.` }
  }
  const receive = (): Pick<RoundStep, 'done' | 'text' | 'badge'> => {
    if (over) return { done: true, text: `${round.closedManually ? '직접 마감했습니다.' : `${end}에 마감했습니다.`}${n ? ` ${n.toLocaleString()}명이 지원했습니다.` : ''}` }
    return state === 'OPEN' ? { done: false, text: `${end}에 자동으로 마감됩니다.`, badge: { label: '모집 중', tone: 'success' } } : { done: false, text: `${start}부터 ${end}까지 지원을 받습니다.`, badge: { label: '시작 전', tone: 'muted' } }
  }
  const review = (): Pick<RoundStep, 'done' | 'text' | 'badge'> => {
    if (!over || !doc || !interview) return { done: false, text: waiting }
    const { total, pending } = doc.summary
    if (pending) return { done: false, text: `${total}명 중 ${total - pending}명을 정했습니다.`, badge: warn(`미정 ${pending}명`) }
    if (!doc.locked) return { done: false, text: '모두 정했습니다. 결과를 확정하면 메일을 보낼 수 있습니다.', badge: warn('확정 전') }
    const noDate = noInterviewDate(interview)
    if (noDate) return { done: false, text: `확정했습니다. 서류 합격자 ${noDate}명의 면접 일정이 없습니다.`, badge: warn('면접 일정 필요') }
    const left = mailLeft(doc)
    if (left) return { done: false, text: `확정했습니다. 결과 메일을 ${left}명에게 보내야 합니다.`, badge: warn(`메일 ${left}명 남음`) }
    return { done: true, text: '확정하고 결과 메일을 모두 보냈습니다.' }
  }
  const meet = (): Pick<RoundStep, 'done' | 'text' | 'badge'> => {
    if (!doc?.locked || !interview) return { done: false, text: '서류 결과를 확정한 뒤 정합니다.' }
    const { total, pending } = interview.summary
    if (interview.locked) return { done: true, text: '확정했습니다.' }
    if (total === 0) return { done: true, text: '서류 합격자가 없습니다.' }
    return { done: false, text: `${total}명 중 ${total - pending}명을 정했습니다.`, badge: warn(pending ? `미정 ${pending}명` : '확정 전') }
  }
  const register = (): Pick<RoundStep, 'done' | 'text' | 'badge'> => {
    if (interview?.summary.total === 0 && doc?.locked) return { done: true, text: '등록할 합격자가 없습니다.' }
    if (!interview?.locked) return { done: false, text: '최종 결과를 확정한 뒤 진행합니다.' }
    const left = mailLeft(interview)
    return left ? { done: false, text: `합격자를 회원으로 등록하고 최종 결과 메일을 ${left}명에게 보내야 합니다.`, badge: warn(`메일 ${left}명 남음`) } : { done: true, text: '최종 결과 메일을 모두 보냈습니다.' }
  }

  const steps: RoundStep[] = [
    { id: 'questions', title: '지원서 질문', short: '질문', done: asked, text: asked ? `질문 ${form.questions.length}개를 저장했습니다.` : '지원자에게 물어볼 질문을 작성합니다.', to: at(adminPath.recruitForm, round.rid), link: asked ? '질문 보기' : undefined },
    {
      id: 'criteria',
      title: '평가 기준',
      short: '평가 기준',
      done: hasCriteria && !broken,
      text: broken ? '채점하던 질문이 삭제되었습니다.' : hasCriteria ? `항목 ${criteria.items.length}개, 합계 ${CRITERIA_WEIGHT_TOTAL}점입니다.` : 'AI가 지원서를 채점할 때 사용합니다.',
      badge: broken ? warn('수정 필요') : undefined,
      to: at(adminPath.recruitCriteria, round.rid),
      link: hasCriteria ? '평가 기준 보기' : undefined,
    },
    {
      id: 'publish',
      title: '지원서 게시',
      short: '게시',
      done: live,
      text: live ? '질문을 게시했습니다.' : published ? '게시한 뒤에 수정한 질문은 아직 게시하지 않았습니다.' : hasCriteria ? '게시한 질문이 지원자에게 표시됩니다.' : '평가 기준을 저장하면 게시할 수 있습니다.',
      badge: published ? warn('수정한 질문 있음') : undefined,
      to: at(adminPath.recruitForm, round.rid),
    },
    { id: 'reserve', title: '모집 예약', short: '예약', ...reserve(), to: at(adminPath.recruitRounds, round.rid) },
    { id: 'receive', title: '지원 접수', short: '접수', ...receive(), to: at(adminPath.recruitRounds, round.rid) },
    { id: 'document', title: '서류 결과와 메일', short: '서류', ...review(), to: at(adminPath.applicants, round.rid), link: n ? '지원자 보기' : undefined },
    { id: 'interview', title: '면접과 최종 결과', short: '면접', ...meet(), to: at(adminPath.applicants, round.rid, '&stage=interview'), link: doc?.locked ? '면접 보기' : undefined },
    { id: 'register', title: '회원 등록과 최종 메일', short: '회원 등록', ...register(), to: at(adminPath.applicants, round.rid, '&stage=interview'), link: interview?.locked ? '면접 보기' : undefined },
  ]
  // 지원자가 없는 채로 마감했으면 심사할 것이 없다
  const current = over && n === 0 ? -1 : steps.findIndex((s) => !s.done)
  return { steps, current }
}
