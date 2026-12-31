import { directionParticle } from '../../ui/confirmText'
import { formatDateTimeLong, formatWhen } from '../../ui/format'
import { isAdminRepoError } from '../common/errors'
import { serverCodeOf } from '../common/http'
import { STAGE_LABEL, type ApplicationRow, type HistoryEntry, type Review, type Stage } from './applications'
import { STAGE_MAIL_LABEL } from './mail'
import type { StageSnapshot } from './progress'
import type { RecruitRepository } from './repository'

/**
 * 지원자 심사의 순서 (화면: 지원자 목록 · 지원서 상세). 새 API 없이 지원서 목록(015)으로 계산한다.
 * 서류: 결과 정하기 → 확정하기 → 면접 일정 정하기 → 메일 보내기. 면접: 결과 정하기 → 확정하기 → 회원 등록하기 → 최종 메일 보내기.
 */

export interface FlowStep {
  label: string
  done: boolean
  /** 옆의 작은 글: '10명 중 7명 결정' · '9.11 17:30, 운영진A' */
  note?: string
}

/**
 * 다음 버튼이 하는 일.
 * document · interview 그 탭으로 / pending 미정만 보기 / first 한 명씩 심사 / lock 결과 확정 / schedule 면접 일정 / register 회원 등록 / mail 결과 메일
 */
export type FlowAct = 'document' | 'interview' | 'pending' | 'first' | 'lock' | 'schedule' | 'register' | 'mail'

export interface ReviewFlow {
  steps: FlowStep[]
  next: { label: string; act: FlowAct } | null
}

/** 면접 일정을 정해야 하는 서류 합격자 */
export const withoutSchedule = (interview: StageSnapshot): ApplicationRow[] => interview.rows.filter((r) => r.result === 'PENDING' && !r.interviewAt)
/** 아직 결과 메일을 받지 못한 지원자 (보내기 전 · 실패) */
export const withoutMail = (s: StageSnapshot): ApplicationRow[] => s.rows.filter((r) => r.mailStatus !== 'SENT')

/** '예시 지원자 10에게' · '3명에게' */
export const toWhom = (rows: readonly { name: string }[]) => `${rows.length === 1 ? rows[0].name : `${rows.length.toLocaleString()}명`}에게`

interface FlowInput {
  stage: Stage
  document: StageSnapshot
  interview: StageSnapshot
  /** 최종 합격자를 모두 회원으로 등록했는지. 아직 모르면 null */
  registered: boolean | null
  /** 접수를 마감했는지. 마감하기 전에는 결과를 확정하지 않는다 (새 지원서가 더 올 수 있음) */
  closed: boolean
  /** 지금 목록이 미정만 보는 중인지 */
  onlyPending: boolean
  now: number
}

export function reviewFlow({ stage, document, interview, registered, closed, onlyPending, now }: FlowInput): ReviewFlow {
  const doc = stage === 'DOCUMENT'
  const s = doc ? document : interview
  const { total, pending, pass } = s.summary
  const sent = total - withoutMail(s).length
  const noDate = withoutSchedule(interview).length
  const decided = (all: number, left: number) => `${all}명 중 ${all - left}명 결정`
  const needsMembers = !doc && s.locked && pass > 0 && registered === false

  const steps: FlowStep[] = [
    { label: doc ? '결과 정하기' : '면접 결과 정하기', done: total > 0 && pending === 0, note: pending ? decided(total, pending) : undefined },
    { label: '확정하기', done: s.locked, note: s.locked && s.lockedAt ? [formatWhen(s.lockedAt, now), s.lockedBy].filter(Boolean).join(', ') : undefined },
    doc
      ? { label: '면접 일정 정하기', done: s.locked && noDate === 0, note: interview.summary.total && (s.locked || !pending) ? decided(interview.summary.total, noDate) : undefined }
      : { label: '회원 등록하기', done: s.locked && (pass === 0 || registered === true) },
    { label: doc ? '메일 보내기' : '최종 메일 보내기', done: s.locked && sent === total, note: sent ? `${sent}명 발송` : undefined },
  ]

  const next = (): ReviewFlow['next'] => {
    if (total === 0) return null
    if (!doc && !document.locked) return { label: '서류 결과 정하기', act: 'document' }
    if (!doc && !s.locked && noDate) return { label: '면접 일정 정하기', act: 'schedule' }
    if (pending) return onlyPending ? { label: '한 명씩 심사하기', act: 'first' } : { label: `미정 ${pending}명 보기`, act: 'pending' }
    if (!s.locked) return closed ? { label: `${STAGE_LABEL[stage]} 결과 확정하기`, act: 'lock' } : null
    if (needsMembers) return { label: '합격자 회원으로 등록하기', act: 'register' }
    if (doc && noDate) return { label: '면접 일정 정하기', act: 'schedule' }
    // 면접 일정이 없는 서류 합격자에게는 메일을 보낼 수 없다 (API-RCT-024)
    const send = withoutMail(s).filter((r) => !doc || r.result !== 'PASS' || r.interviewAt)
    if (send.length) return { label: send.every((r) => r.mailStatus === 'FAILED') ? `${toWhom(send)} 다시 보내기` : `${STAGE_MAIL_LABEL[stage]} 보내기`, act: 'mail' }
    return doc && interview.summary.total && !interview.locked ? { label: '면접 결과 정하기', act: 'interview' } : null
  }
  return { steps, next: next() }
}

/**
 * 최종 합격자(passed)를 모두 회원으로 등록했는지. 목록이 등록 여부를 주면 그대로, 없으면 최종 결과 메일의 미리보기(024 dryRun)가 '먼저 등록하라'고 하는지로 안다.
 * 메일도 아직 연결 전이라 알 수 없으면 아직으로 본다: 여러 번 등록해도 이미 회원인 사람은 서버가 건너뛴다 (027).
 */
export async function membersRegistered(repo: RecruitRepository, rid: string, passed: readonly Pick<ApplicationRow, 'registered'>[]): Promise<boolean> {
  if (passed.every((r) => r.registered !== undefined)) return passed.every((r) => r.registered)
  try {
    await repo.previewResultMails(rid, { stage: 'FINAL', targets: 'ALL' })
    return true
  } catch (e) {
    if (isAdminRepoError(e) && (e.code === 'NOT_READY' || serverCodeOf(e) === 'MEMBERS_NOT_REGISTERED')) return false
    throw e
  }
}

/**
 * 이 지원자 다음에 볼 미정 지원자: 보던 목록에서 뒤 → 앞 → 목록에 없는 나머지. left 는 이 지원자를 뺀 미정 수.
 */
export function nextPending(aid: string, order: readonly string[], pool: readonly Pick<ApplicationRow, 'aid' | 'result'>[]): { aid: string | null; left: number } {
  const waiting = new Set(pool.filter((r) => r.result === 'PENDING' && r.aid !== aid).map((r) => r.aid))
  const at = order.indexOf(aid)
  const line = [...order.slice(at + 1), ...order.slice(0, Math.max(0, at)), ...pool.map((r) => r.aid)]
  return { aid: line.find((x) => waiting.has(x)) ?? null, left: waiting.size }
}

/** 내 의견인지. 서버가 쓴 사람의 id 를 주지 않으면 이름으로 */
export const isMine = (r: Pick<Review, 'reviewerId' | 'reviewerName'>, me: { id: string; name: string }) => (r.reviewerId === null ? r.reviewerName === me.name : r.reviewerId === me.id)

/** 서버의 이력 코드 (backend/docs/rct-data-model.md 3-7) */
const HISTORY_ACTION: Record<string, string> = {
  RESULT_CHANGED: '결과 변경',
  STAGE_CONFIRMED: '결과 확정',
  STAGE_UNLOCKED: '결과 확정 해제',
  INTERVIEW_SCHEDULED: '면접 일정',
  EMAIL_CHANGED: '이메일 수정',
  RESCORE_REQUESTED: '다시 채점 요청',
  DELETED: '삭제',
}
const HISTORY_VALUE: Record<string, string> = { PENDING: '미정', PASS: '합격', FAIL: '불합격' }
/** 서류와 면접에 모두 있는 일. 전형을 알면 앞에 붙인다: '서류 결과 변경' */
const PER_STAGE = new Set(['RESULT_CHANGED', 'STAGE_CONFIRMED', 'STAGE_UNLOCKED'])
/** 서버가 이력에 적는 면접 시각: '2027-03-05T10:00:00+09:00' */
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
/** 021 부터는 길이와 장소까지 한 줄로: '2027-03-10 14:00 · 30분 · 신공학관 3층' (한국 시각, 장소는 없을 수 있다) */
const INTERVIEW_LINE = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) · (\d+분)(?: · (.+))?$/

function historyValue(v: string): string {
  if (ISO_TIME.test(v)) return formatDateTimeLong(v)
  const line = INTERVIEW_LINE.exec(v)
  if (!line) return HISTORY_VALUE[v] ?? v
  const [, day, time, length, place] = line
  return [formatDateTimeLong(`${day}T${time}:00+09:00`), length, place].filter(Boolean).join(', ')
}

/** 처리 이력 한 줄: '결과 변경: 미정에서 서류 합격으로' · '채점: 76점'. 서버가 코드로 주는 값(016 예)과 시각은 우리말로 */
export function historyText({ action, before, after, stage }: Pick<HistoryEntry, 'action' | 'before' | 'after' | 'stage'>): string {
  const name = `${stage && PER_STAGE.has(action) ? `${STAGE_LABEL[stage]} ` : ''}${HISTORY_ACTION[action] ?? action}`
  const word = historyValue
  // 서류 합격을 취소하면 면접 일정이 함께 지워진다 (019). 이때 after 는 '삭제'
  if (action === 'INTERVIEW_SCHEDULED' && after === '삭제') return before ? `${name} 삭제: ${word(before)}` : `${name} 삭제`
  if (before && after) return `${name}: ${word(before)}에서 ${word(after)}${directionParticle(word(after))}`
  return after ? `${name}: ${word(after)}` : name
}
