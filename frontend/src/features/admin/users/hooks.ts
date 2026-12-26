import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { RESEND_GAP_MS } from '../data/users/rules'

/** 방금 보낸 초대 메일의 결과. sent 보냄 (1분 동안은 다시 보낼 수 없다, F-AUTH-003 5) · failed 보내지 못함 */
export type MailState = 'sent' | 'failed'

/**
 * 이 화면에서 보낸 초대 메일의 결과를 사람마다 기억한다 (목록 API 는 메일이 실패했는지 알려 주지 않는다).
 * sent 는 1분 뒤에 지워져 [초대 메일 재발송]이 다시 나오고, failed 는 다시 보낼 때까지 남는다.
 */
export function useMailState() {
  const [states, setStates] = useState<Readonly<Record<string, MailState | undefined>>>({})
  const timers = useRef(new Map<string, number>())
  useEffect(() => {
    const map = timers.current
    return () => map.forEach((t) => window.clearTimeout(t))
  }, [])
  const mark = useCallback((userId: string, state: MailState | undefined) => {
    window.clearTimeout(timers.current.get(userId))
    setStates((x) => ({ ...x, [userId]: state }))
    if (state === 'sent') timers.current.set(userId, window.setTimeout(() => setStates((x) => ({ ...x, [userId]: undefined })), RESEND_GAP_MS))
  }, [])
  return { states, mark }
}

/**
 * 누른 버튼이 사라질 때 초점 지키기: [초대 메일 재발송]은 보내고 나면 '발송 완료'로 바뀌고, 유형을 바꾼 사람은 거른 목록에서 빠진다.
 * 초점을 잃었으면 같은 줄의 [수정](data-focus-key, 폰에서는 그 줄의 첫 버튼)으로, 줄도 없으면 fallback(목록 제목)으로 옮긴다.
 *   const keepFocus = useFocusKeeper(tableRef, headRef, data)
 *   keepFocus(userId)
 */
export function useFocusKeeper(root: RefObject<HTMLElement | null>, fallback: RefObject<HTMLElement | null>, trigger: unknown) {
  const pending = useRef<string | null>(null)
  const settle = useCallback(
    (key: string) => {
      const active = document.activeElement
      // 판이 돌려줄 버튼을 잃으면 본문(#admin-main)으로 가므로 그것도 '잃음'으로 본다
      if (active && active !== document.body && active.isConnected && active.id !== 'admin-main') return
      const row = root.current?.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(key)}"]`)
      const target = row?.matches('button') ? row : (row?.querySelector<HTMLElement>('button') ?? fallback.current)
      target?.focus({ preventScroll: true })
    },
    [root, fallback],
  )
  // 목록이 새로 그려진 첫 번째 때 한 번 더 본다
  useEffect(() => {
    const key = pending.current
    if (!key) return
    pending.current = null
    settle(key)
  }, [trigger, settle])
  return useCallback(
    (key: string) => {
      pending.current = key
      requestAnimationFrame(() => settle(key))
    },
    [settle],
  )
}
