import { useEffect, useRef, type RefObject } from 'react'

/** 초점을 돌려줄 수 있는 자리인지: 문서에 있고, 닫힌 <dialog> 안이 아니고, 화면에 그려져 있다 */
function canTakeFocus(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el?.isConnected) return false
  if (el.closest('dialog:not([open])')) return false
  return el.getClientRects().length > 0
}

/**
 * open 값에 맞춰 <dialog> 를 showModal / close 한다 (폰 메뉴).
 * showModal 이라 바깥은 inert 가 되어 초점이 창 안에만 돈다. Esc 는 브라우저가 닫는다.
 * 닫힐 때(어떤 방법이든) 열기 전에 초점이 있던 곳으로 돌려준다.
 */
export function useModalDialog(open: boolean, initialFocus?: RefObject<HTMLElement | null>) {
  const ref = useRef<HTMLDialogElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      d.showModal()
      initialFocus?.current?.focus()
    } else if (!open && d.open) {
      d.close()
    }
  }, [open, initialFocus])

  /** dialog 의 onClose 에서 부른다 */
  const restoreFocus = () => {
    const back = returnTo.current
    returnTo.current = null
    if (canTakeFocus(back)) back.focus({ preventScroll: true })
  }

  return { ref, restoreFocus }
}
