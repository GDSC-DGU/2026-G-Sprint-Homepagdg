import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { stepsOf, type RoundProgress, type RoundStep, type StepId } from '../data/recruit/progress'
import type { Recruitment } from '../data/recruit/rounds'
import { StatusBadge } from '../ui'
import { IconCheck } from '../ui/icons'
import s from './setup.module.css'

/** 동그라미: 끝난 단계는 채우고 체크, 지금 단계는 진한 테두리 */
function Dot({ step, no, current }: { step: RoundStep; no: number; current: boolean }) {
  return (
    <span className={s.dot} data-state={step.done ? 'done' : current ? 'now' : undefined}>
      {step.done ? <IconCheck /> : no}
    </span>
  )
}
const doneText = (step: RoundStep) => step.done && <span className="visually-hidden"> (완료)</span>

/** 모집 회차 화면의 진행 순서. actions 는 그 단계에서 바로 할 일 (예약 취소 · 지금 마감 …) */
export function StepList({ round, progress, now, actions }: { round: Recruitment; progress: RoundProgress; now: number; actions: Partial<Record<StepId, ReactNode>> }) {
  const { steps, current } = stepsOf(round, progress, now)
  return (
    <ol className={s.steps} aria-label="진행 순서">
      {steps.map((step, i) => (
        <li key={step.id} className={s.step} data-now={i === current || undefined} data-done={step.done || undefined} aria-current={i === current ? 'step' : undefined}>
          <Dot step={step} no={i + 1} current={i === current} />
          <span className={s.stepTitle}>
            {step.title}
            {doneText(step)}
          </span>
          <span className={s.stepText}>
            {step.text}
            {i === current && step.badge && <StatusBadge tone={step.badge.tone}>{step.badge.label}</StatusBadge>}
          </span>
          <span className={s.stepEnd}>
            {actions[step.id] ??
              (step.link && (
                <Link className={s.stepLink} to={step.to}>
                  {step.link}
                </Link>
              ))}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** 모집 진행 줄: 지원서 질문 · 평가 기준 화면 위에 똑같이 붙는다. 폰에서는 지금 단계만 이름이 보인다 */
export function StepLine({ round, progress, now }: { round: Recruitment; progress: RoundProgress; now: number }) {
  const { steps, current } = stepsOf(round, progress, now)
  return (
    <nav className={s.line} aria-label="모집 진행 순서">
      <ol>
        {steps.map((step, i) => (
          <li key={step.id} data-passed={i <= current || (current < 0 && step.done) || undefined} data-now={i === current || undefined}>
            <Link to={step.to} aria-current={i === current ? 'step' : undefined} data-done={step.done || undefined}>
              <Dot step={step} no={i + 1} current={i === current} />
              <span className={s.lineName}>
                {step.short}
                {doneText(step)}
              </span>
              {i === current && step.badge && (
                <span className={s.lineBadge}>
                  <StatusBadge tone={step.badge.tone}>{step.badge.label}</StatusBadge>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  )
}
