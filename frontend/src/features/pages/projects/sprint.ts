import { koreanDate } from '@/lib/date'

/**
 * 지금 기수 G-Sprint 단계 줄 (화면과 상관없는 계산만). sprint.test.ts 에 테스트.
 * 날짜는 config/site.ts 의 SPRINT 에서만 온다.
 */

export interface SprintStepInput {
  label: string
  date: string
  /** 여러 날 하는 단계(개발)의 마지막 날 */
  endDate?: string
}

/** 지난 단계 · 지금 강조하는 단계 하나 · 남은 단계 */
export type StepState = 'done' | 'next' | 'later'

export interface SprintStep {
  label: string
  /** '10월 27일' · '11월 3일~1월 8일' */
  when: string
  state: StepState
}

/** 끝난 날이 지난 단계는 done, 그다음 하나는 next, 나머지는 later. 그날 당일은 아직 지나지 않았다 */
export function sprintSteps(steps: readonly SprintStepInput[], today: string): SprintStep[] {
  const now = steps.findIndex((st) => (st.endDate ?? st.date) >= today)
  return steps.map((st, i) => ({
    label: st.label,
    when: st.endDate ? `${koreanDate(st.date)}~${koreanDate(st.endDate)}` : koreanDate(st.date),
    state: now < 0 || i < now ? 'done' : i === now ? 'next' : 'later',
  }))
}
