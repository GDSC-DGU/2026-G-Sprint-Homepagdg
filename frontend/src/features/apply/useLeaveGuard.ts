import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

/**
 * 쓰던 답이 있으면 사이트 안에서 다른 화면으로 가기 전에 묻는다 (저장돼 있으므로 탭 닫기 · 새로고침은 막지 않는다).
 * 같은 주소 안 이동(?preview= 등)은 묻지 않는다. onAsk 는 묻기 직전에 저장할 때 쓴다.
 */
export function useLeaveGuard(dirty: boolean, sent: { current: boolean }, onAsk: () => void) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !sent.current && currentLocation.pathname !== nextLocation.pathname)
  const asking = blocker.state === 'blocked'
  useEffect(() => {
    if (asking) onAsk()
    // 물을 때 한 번만 저장한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asking])
  return { asking, stay: () => blocker.reset?.(), go: () => blocker.proceed?.() }
}
