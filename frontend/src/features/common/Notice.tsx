import type { ReactNode, Ref } from 'react'
import s from './notice.module.css'

/**
 * 일이 끝났거나 할 수 없을 때의 화면: 가운데 제목(두 줄) → 설명 → 주 버튼 → 글자 버튼. children 은 그 아래에 이어지는 내용.
 * 지원서를 냈을 때 · 모집 기간이 아닐 때 쓴다.
 */
export function Notice({ title, lead, actions, titleRef, children }: { title: readonly string[]; lead: readonly string[]; actions: ReactNode; titleRef?: Ref<HTMLHeadingElement>; children?: ReactNode }) {
  return (
    <div className={`container ${s.notice}`}>
      <h1 ref={titleRef} tabIndex={-1} className={s.title}>
        {title.map((line) => (
          <span key={line}>{line} </span>
        ))}
      </h1>
      <p className={s.lead}>
        {lead.map((line) => (
          <span key={line}>{line} </span>
        ))}
      </p>
      <div className={s.actions}>{actions}</div>
      {children}
    </div>
  )
}

/** 불러오지 못했을 때 한 구역에: 무엇이 안 됐는지 → 할 일 → 버튼 */
export function Failed({ title, body, action }: { title: string; body: string; action: ReactNode }) {
  return (
    <div className={s.failed} role="alert">
      <p className={s.failedTitle}>{title}</p>
      <p>{body}</p>
      <div>{action}</div>
    </div>
  )
}
