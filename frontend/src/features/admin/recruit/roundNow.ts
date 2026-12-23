import { roundTodos } from '../data/dashboard/todo'
import { koreanTime, type RoundProgress } from '../data/recruit/progress'
import { roundState, type Recruitment } from '../data/recruit/rounds'

/** 모집 회차 화면에서 바로 하는 일 */
export type RoundAct = 'reserve' | 'edit' | 'reopen'

export interface RoundNow {
  title: string
  detail: string
  /** 다른 화면으로 가면 to, 이 화면에서 바로 하면 act */
  action?: { label: string; to?: string; act?: RoundAct }
}

/** 이 화면의 버튼은 '~하러 가기'가 아니라 바로 하는 말 */
const ACT_LABEL: Record<RoundAct, string> = { reserve: '모집 예약하기', edit: '모집 기간 수정하기', reopen: '다시 예약하기' }

/**
 * 회차의 '지금 할 일' 하나. 대시보드와 같은 문장을 쓰고(data/dashboard/todo.ts), 회차 이름은 위에 있으므로 '5기'는 뺀다.
 * 할 일이 없을 때도 지금 어떤 상태인지 알려 준다.
 */
export function roundNow(round: Recruitment, p: RoundProgress, now: number): RoundNow {
  const state = roundState(round, now)
  if (state === 'CANCELED') return { title: '모집 예약을 취소했습니다', detail: `다시 예약하면 ${koreanTime(round.applyStartAt)}에 자동으로 시작됩니다.`, action: { label: ACT_LABEL.reopen, act: 'reopen' } }
  const [todo] = roundTodos(round, p, now)
  if (todo)
    return {
      title: todo.title.replace(`${round.cohort}기 `, ''),
      detail: todo.detail,
      action: todo.act ? { label: ACT_LABEL[todo.act], act: todo.act } : { label: todo.action, to: todo.to },
    }
  if (state === 'OPEN') return { title: '지원을 받고 있습니다', detail: `${koreanTime(round.applyEndAt)}에 자동으로 마감됩니다.` }
  if (state === 'RESERVED') return { title: `${koreanTime(round.applyStartAt)}에 시작합니다`, detail: '모집이 자동으로 시작됩니다. 지금은 할\u00a0일이 없습니다.' }
  if (round.applicationCount === 0) return { title: '접수된 지원서가 없습니다', detail: '모집을 마감했습니다.' }
  if (!p.interview) return { title: `${round.applicationCount.toLocaleString()}명이 지원했습니다`, detail: '지원자 심사 기능은 서버에서 준비하고 있습니다.' }
  if (p.interview.summary.pending > 0) return { title: '면접을 진행하고 있습니다', detail: '면접을 마친 지원자가 생기면 결과를 정해 주세요.' }
  return { title: '모집을 모두 마쳤습니다', detail: '합격자를 회원으로 등록하고 결과 메일을 모두 보냈습니다.' }
}
