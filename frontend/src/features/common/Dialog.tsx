import { useEffect, useId, useRef, type ReactNode } from 'react'
import { ErrorText } from '@/features/form/fields'
import s from './dialog.module.css'

/**
 * 공개 화면의 팝업 (2026-12-23 새 디자인). 되돌릴 수 없는 일과, 쓰던 화면에서 나갈 때만 쓴다.
 * 진짜 <dialog> + showModal: Esc 로 닫히고, 초점이 밖으로 나가지 않고, 닫히면 연 자리로 돌아간다. 폰에서는 아래 시트.
 * children = 버튼. 안전한 쪽(계속 작성하기 · 닫기)에 autoFocus 를 준다. 관리자는 features/admin/ui/Dialog 를 쓴다.
 */
export function Dialog({ open, onClose, title, body, error, children }: { open: boolean; onClose: () => void; title: string; body: readonly string[]; /** 누른 일이 안 됐을 때 버튼 위에 */ error?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (!d || typeof d.showModal !== 'function') return
    if (open && !d.open) {
      d.showModal()
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={s.inner}>
        <h2 id={`${id}-title`}>{title}</h2>
        <p id={`${id}-body`}>
          {body.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </p>
        {error && (
          <div className={s.error} role="alert">
            <ErrorText>{error}</ErrorText>
          </div>
        )}
        <div className={s.buttons}>{children}</div>
      </div>
    </dialog>
  )
}
