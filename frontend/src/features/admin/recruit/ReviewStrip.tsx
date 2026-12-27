import type { ReactNode } from 'react'
import type { FlowStep } from '../data/recruit/review'
import { IconCheck } from '../ui/icons'
import s from './applicants.module.css'

/** 전형 하나의 할 일 순서 한 줄과 다음 버튼 */
export function ReviewStrip({ steps, children }: { steps: readonly FlowStep[]; children: ReactNode }) {
  const now = steps.findIndex((x) => !x.done)
  return (
    <div className={s.strip}>
      <ol aria-label="할 일 순서">
        {steps.map((x, i) => (
          <li key={x.label} data-state={x.done ? 'done' : i === now ? 'now' : undefined} aria-current={i === now ? 'step' : undefined}>
            {x.done ? <IconCheck /> : <i aria-hidden="true" />}
            <span>
              {x.label}
              {x.done && <span className="visually-hidden"> (완료)</span>}
            </span>
            {x.note && <small>{x.note}</small>}
          </li>
        ))}
      </ol>
      <div className={s.stripEnd}>{children}</div>
    </div>
  )
}
