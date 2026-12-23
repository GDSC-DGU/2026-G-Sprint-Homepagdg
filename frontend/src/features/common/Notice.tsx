import type { ReactNode, Ref } from 'react'
import s from './notice.module.css'

/**
 * 일이 끝났거나 할 수 없을 때의 화면: 가운데 제목(두 줄) → 설명 → 주 버튼 → 글자 버튼. children 은 그 아래에 이어지는 내용.
 * 지원서를 냈을 때 · 모집 기간이 아닐 때 · 모집 글을 올리거나 지웠을 때 쓴다. short 이면 넓은 화면에서 제목과 설명을 한 줄로 잇는다.
 */
export function Notice({ title, lead, actions, short = false, titleRef, children }: { title: readonly string[]; lead: readonly string[]; actions: ReactNode; short?: boolean; titleRef?: Ref<HTMLHeadingElement>; children?: ReactNode }) {
  return (
    <div className={`container ${s.notice}`} data-short={short || undefined}>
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

interface BlockProps {
  title: string
  body: string
  action?: ReactNode
}

/** 불러오지 못했을 때 한 구역에: 무엇이 안 됐는지 → 할 일 → 버튼 */
export function Failed(props: BlockProps) {
  return <Block {...props} alert />
}

/** 보여 줄 것이 없을 때 (조건에 맞는 글 없음 등): Failed 와 같은 모양, 위아래에 선 */
export function Empty(props: BlockProps) {
  return <Block {...props} />
}

function Block({ title, body, action, alert = false }: BlockProps & { alert?: boolean }) {
  return (
    <div className={s.failed} role={alert ? 'alert' : undefined} data-lined={alert ? undefined : ''}>
      <p className={s.failedTitle}>{title}</p>
      <p>{body}</p>
      {action && <div>{action}</div>}
    </div>
  )
}
