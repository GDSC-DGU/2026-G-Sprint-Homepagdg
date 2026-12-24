import { useCallback, useState } from 'react'

/** 화면 읽기에만 들리는 알림 한 줄 (순서 바꾸기 · 상태 변화). 같은 문장을 다시 말할 수 있게 번호를 붙여 새로 그린다 */
export function useAnnouncer() {
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null)
  const say = useCallback((text: string) => setMsg((m) => ({ text, n: (m?.n ?? 0) + 1 })), [])
  const node = (
    <p className="visually-hidden" role="status" aria-live="polite">
      {msg && <span key={msg.n}>{msg.text}</span>}
    </p>
  )
  return { say, node }
}
