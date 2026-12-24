import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ConfirmDialog } from './Dialog'
import type { ConfirmText } from './confirmText'
import { ConfirmContext, ToastContext, type ConfirmFn, type ToastAction, type ToastApi } from './feedback'
import s from './overlay.module.css'

type Tone = 'success' | 'info' | 'error'
interface Toast {
  id: number
  tone: Tone
  message: string
  action?: ToastAction
}

const AUTO_HIDE_MS = 5000
/** 누를 버튼이 있는 알림은 더 오래 */
const ACTION_HIDE_MS = 12_000

function ToastItem({ toast, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (toast.tone === 'error' || paused) return
    const timer = window.setTimeout(() => onClose(toast.id), toast.action ? ACTION_HIDE_MS : AUTO_HIDE_MS)
    return () => window.clearTimeout(timer)
  }, [toast.id, toast.tone, toast.action, paused, onClose])
  return (
    <div className={s.toast} data-tone={toast.tone} data-button={toast.tone === 'error' || !!toast.action || undefined} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <p>{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            onClose(toast.id)
            toast.action?.onClick()
          }}
        >
          {toast.action.label}
        </button>
      )}
      {toast.tone === 'error' && (
        <button type="button" aria-label="알림 닫기" onClick={() => onClose(toast.id)}>
          닫기
        </button>
      )}
    </div>
  )
}

/**
 * 토스트 + 확인 팝업 제공자 (관리자 화면 맨 바깥에 하나, AdminRoot).
 * 알림 칸 두 개(role=status · role=alert)는 처음부터 문서에 있어서, 안에 생긴 문장을 화면 읽기가 바로 읽는다.
 */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const push = useCallback((tone: Tone, message: string, action?: ToastAction) => {
    const id = ++seq.current
    // 새 알림이 앞의 알림을 대신한다. 직접 닫는 오류만 남긴다 (모두 2개까지)
    setToasts((prev) => [...prev.filter((t) => t.tone === 'error' && t.message !== message), { id, tone, message, action }].slice(-2))
  }, [])
  const close = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), [])
  const toastApi = useMemo<ToastApi>(() => ({ success: (m, a) => push('success', m, a), info: (m, a) => push('info', m, a), error: (m) => push('error', m) }), [push])

  const [pending, setPending] = useState<(ConfirmText & { resolve: (ok: boolean) => void }) | null>(null)
  const [open, setOpen] = useState(false)
  const confirm = useCallback<ConfirmFn>(
    (text) =>
      new Promise<boolean>((resolve) => {
        setPending({ ...text, resolve })
        setOpen(true)
      }),
    [],
  )
  const settle = (ok: boolean) => {
    pending?.resolve(ok)
    setOpen(false)
  }

  const polite = toasts.filter((t) => t.tone !== 'error')
  const assertive = toasts.filter((t) => t.tone === 'error')

  return (
    <ToastContext.Provider value={toastApi}>
      <ConfirmContext.Provider value={confirm}>
        {children}
        {pending && (
          <ConfirmDialog
            open={open}
            title={pending.title}
            body={pending.body}
            items={pending.items}
            unit={pending.unit}
            facts={pending.facts}
            points={pending.points}
            confirmLabel={pending.confirmLabel}
            cancelLabel={pending.cancelLabel}
            tone={pending.tone}
            onConfirm={() => settle(true)}
            onCancel={() => settle(false)}
          />
        )}
        <div className={s.toasts}>
          <div role="status" className={s.toastRegion}>
            {polite.map((t) => (
              <ToastItem key={t.id} toast={t} onClose={close} />
            ))}
          </div>
          <div role="alert" className={s.toastRegion}>
            {assertive.map((t) => (
              <ToastItem key={t.id} toast={t} onClose={close} />
            ))}
          </div>
        </div>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  )
}
