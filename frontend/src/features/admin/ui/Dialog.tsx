import { useCallback, useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { Button } from './Button'
import type { ConfirmText } from './confirmText'
import { Facts } from './PageHeader'
import { IconClose } from './icons'
import s from './overlay.module.css'

const FOCUSABLE = 'input:not([type="hidden"]):not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'

/** 확인 팝업에 이름을 보여 줄 개수 */
const ITEMS_SHOWN = 5

/** 초점을 돌려줄 수 있는 곳인지 (문서에 있고, 닫힌 팝업 안이 아니고, 보임) */
function canTakeFocus(el: HTMLElement | null): el is HTMLElement {
  if (!el?.isConnected) return false
  if (el.closest('dialog:not([open])')) return false
  return el.getClientRects().length > 0
}

export interface DialogProps {
  open: boolean
  /** Esc · [닫기]로 닫을 때. dismissible=false 면 부르지 않는다 */
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** 아래 버튼 줄 (오른쪽 정렬: 글자만 있는 [닫기] + 결과를 적은 버튼 하나) */
  footer?: ReactNode
  /** 버튼 줄 왼쪽 (삭제 · 보조 안내) */
  footerStart?: ReactNode
  /** side: 화면 오른쪽에 붙는 판 (목록 한 줄의 자세한 내용 · 추가와 수정 폼) */
  size?: 'sm' | 'md' | 'lg' | 'side'
  /**
   * false 면 닫을 수 없는 팝업 (끝까지 진행하거나 정해진 버튼으로만 나가야 하는 팝업).
   * Esc 를 막고, 브라우저가 억지로 닫으면 다시 연다. [닫기] 버튼도 없다.
   */
  dismissible?: boolean
  /**
   * 쓰던 내용이 있어 닫기 전에 물어야 하면 true. Esc 로 먼저 닫히지 않고 onClose 만 부른다
   * (부르는 쪽이 물어보고 open 을 false 로 바꾼다).
   */
  guarded?: boolean
  /** 열릴 때 초점을 줄 곳. 없으면 본문의 첫 입력 칸 · 버튼 */
  initialFocus?: RefObject<HTMLElement | null>
  /** <form> 으로 감싸서 Enter 로 제출 (footer 의 type="submit" 버튼) */
  onSubmit?: () => void
}

/**
 * 팝업: 진짜 <dialog> + showModal. 바깥은 inert(초점 가두기), Esc 로 닫힘, 닫히면 연 버튼으로 초점이 돌아간다.
 * 제목(h2)이 팝업 이름(aria-labelledby), 설명이 aria-describedby.
 * 팝업 안 오류는 토스트가 아니라 팝업 안 글로 보여 준다 (팝업이 열린 동안 바깥 알림은 화면 읽기가 못 읽는다).
 *
 *   <Dialog open={open} onClose={() => setOpen(false)} title="후기 추가" size="side" onSubmit={save}
 *     footer={<><Button variant="ghost" onClick={() => setOpen(false)}>닫기</Button><Button type="submit" busy={saving}>저장하기</Button></>}>
 *     <TextField label="이름" required … />
 *   </Dialog>
 */
export function Dialog({ open, onClose, title, description, children, footer, footerStart, size = 'md', dismissible = true, guarded = false, initialFocus, onSubmit }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const footRef = useRef<HTMLDivElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)
  const titleId = useId()
  const descId = useId()

  const restore = useCallback(() => {
    const back = returnTo.current
    returnTo.current = null
    if (canTakeFocus(back)) back.focus({ preventScroll: true })
    else document.getElementById('admin-main')?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      d.showModal()
      const target = initialFocus?.current ?? bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE) ?? footRef.current?.querySelector<HTMLElement>('button:not([disabled])')
      target?.focus()
    } else if (!open && d.open) {
      d.close()
    }
  }, [open, initialFocus])

  // 글만 길게 넘치는 본문은 누를 것이 없어 키보드로 내릴 수 없다. 그때만 본문이 초점을 받게 한다
  useEffect(() => {
    const body = bodyRef.current
    if (!body) return
    if (body.scrollHeight > body.clientHeight && !body.querySelector(FOCUSABLE)) body.tabIndex = 0
    else body.removeAttribute('tabindex')
  })

  // 열린 채로 화면을 떠나 팝업이 사라질 때도 초점을 돌려준다.
  // 문서에서 빠졌을 때만 (개발 모드 StrictMode 의 '가짜 언마운트'에서는 그대로 둔다: 돌려줄 곳을 잃지 않게)
  useEffect(() => {
    const d = ref.current
    return () => {
      if (returnTo.current && !d?.isConnected) restore()
    }
  }, [restore])

  // 닫힘 이벤트 (Esc · d.close()). 핸들러는 렌더마다 새로 붙어 지금 props 를 본다
  const onDialogClose = () => {
    if (open && (!dismissible || guarded)) {
      // 닫을 수 없거나 먼저 물어야 하는 팝업을 브라우저가 닫았으면(Esc 두 번 등) 다시 연다
      ref.current?.showModal()
      if (guarded) onClose()
      return
    }
    restore()
    if (open) onClose()
  }

  const content = (
    <>
      <div className={s.head}>
        <div className={s.headText}>
          <h2 id={titleId} className={s.title}>
            {title}
          </h2>
          {description && (
            <p id={descId} className={s.desc}>
              {description}
            </p>
          )}
        </div>
        {/* 묻는 팝업(sm)은 아래 [닫기]로 닫는다 */}
        {dismissible && size !== 'sm' && (
          <button type="button" className={s.close} aria-label="닫기" onClick={() => onClose()}>
            <IconClose />
          </button>
        )}
      </div>
      {children !== undefined && (
        <div ref={bodyRef} className={s.body}>
          {children}
        </div>
      )}
      {(footer || footerStart) && (
        <div ref={footRef} className={s.foot}>
          {footerStart && <div className={s.footStart}>{footerStart}</div>}
          {footer}
        </div>
      )}
    </>
  )

  return (
    <dialog
      ref={ref}
      className={`${s.dialog} ${s[size]}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        // 안에 겹쳐 연 팝업 · 파일 창의 cancel 이 올라온 것은 이 팝업의 일이 아니다
        if (e.target !== e.currentTarget) return
        if (!dismissible || guarded) e.preventDefault()
        // 브라우저가 막지 못하게 한 cancel(Esc 를 잇달아 누름)은 곧 닫힌다 → onDialogClose 가 다시 열고 묻는다
        if (guarded && e.cancelable) onClose()
      }}
      onClose={onDialogClose}
    >
      {onSubmit ? (
        <form
          style={{ display: 'contents' }}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            onSubmit()
          }}
        >
          {content}
        </form>
      ) : (
        content
      )}
    </dialog>
  )
}

/**
 * 확인 팝업 (삭제 · 비활성화 · 발송 …). 문구는 ui/confirmText.ts 규칙을 따른다.
 * 열리면 [닫기]에 초점 (되돌리기 어려운 일을 Enter 한 번으로 하지 않게).
 *
 *   <ConfirmDialog open={!!target} {...deleteConfirm('글', ids.length, '홈페이지에서 바로 사라집니다. 삭제하면 되돌릴 수 없습니다.')}
 *     busy={removing} onConfirm={remove} onCancel={() => setTarget(null)} />
 * 간단히는 useConfirm() (ConfirmProvider 가 하나를 띄운다).
 */
export function ConfirmDialog({
  open,
  title,
  body,
  items,
  unit = '개',
  facts,
  points,
  confirmLabel,
  cancelLabel = '닫기',
  tone = 'default',
  busy,
  onConfirm,
  onCancel,
  children,
}: ConfirmText & { open: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void; children?: ReactNode }) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      size="sm"
      title={title}
      description={body}
      initialFocus={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {items && items.length > 0 ? (
        <ul className={s.items}>
          {items.slice(0, ITEMS_SHOWN).map((t, i) => (
            <li key={i}>{t}</li>
          ))}
          {items.length > ITEMS_SHOWN && (
            <li>
              외 {items.length - ITEMS_SHOWN}
              {unit}
            </li>
          )}
        </ul>
      ) : (
        (facts && <Facts items={facts} />) ??
        (points && (
          <ul className={s.points}>
            {points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )) ??
        children
      )}
    </Dialog>
  )
}
