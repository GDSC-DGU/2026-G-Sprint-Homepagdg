import s from './stepList.module.css'

export interface StepItem {
  name: string
  when: string
  body?: readonly string[]
  /** done = 끝난 일(체크), now = 지금 하는 일(주황) */
  state?: 'done' | 'now'
}

/** 번호와 세로 선으로 이은 순서 (지원하기의 모집 과정 · 지원서를 낸 뒤의 다음 단계) */
export function StepList({ steps, className = '' }: { steps: readonly StepItem[]; className?: string }) {
  return (
    <ol className={`${s.steps} ${className}`}>
      {steps.map((x, i) => (
        <li key={x.name} className={s.step} data-state={x.state} aria-current={x.state === 'now' ? 'step' : undefined}>
          <span className={s.no} aria-hidden="true">
            {x.state === 'done' ? (
              <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
                <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              i + 1
            )}
          </span>
          <div>
            <h3>{x.name}</h3>
            <p className={s.when}>{x.when}</p>
            {x.body && x.body.length > 0 && (
              <p>
                {x.body.map((line) => (
                  <span key={line} className={s.line}>
                    {line}{' '}
                  </span>
                ))}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
