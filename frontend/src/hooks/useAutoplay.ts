import { useEffect, useState } from 'react'

/** 저절로 넘기기. paused 이거나 탭이 숨겨졌거나 '동작 줄이기'면 쉬고, 풀리면 처음부터 다시 센다 */
export function useAutoplay(tick: () => void, ms: number, paused: boolean) {
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden)
  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  useEffect(() => {
    if (paused || hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(tick, ms)
    return () => window.clearInterval(id)
  }, [tick, ms, paused, hidden])
}
