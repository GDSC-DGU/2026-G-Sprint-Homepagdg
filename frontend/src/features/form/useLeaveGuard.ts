import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

interface Options {
  /** 묻기 직전에 할 일 (쓰던 답 저장) */
  onAsk?: () => void
  /** 저장해 두지 않는 화면은 true: 탭 닫기 · 새로고침도 브라우저가 한 번 묻는다 */
  unload?: boolean
}

/**
 * 쓰던 내용이 있으면 사이트 안에서 다른 화면으로 가기 전에 묻는다. 저장을 마친 뒤(sent)의 이동은 묻지 않는다.
 * 같은 주소 안 이동(?preview= 등)도 묻지 않는다.
 */
export function useLeaveGuard(dirty: boolean, sent: { current: boolean }, { onAsk, unload = false }: Options = {}) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !sent.current && currentLocation.pathname !== nextLocation.pathname)
  const asking = blocker.state === 'blocked'
  useEffect(() => {
    if (asking) onAsk?.()
    // 물을 때 한 번만 저장한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asking])
  useEffect(() => {
    if (!unload || !dirty) return
    const ask = (e: BeforeUnloadEvent) => {
      if (!sent.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [unload, dirty, sent])
  return { asking, stay: () => blocker.reset?.(), go: () => blocker.proceed?.() }
}
