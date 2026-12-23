import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/** 이 창에서 처음 연 주소의 기록. 새로 고치거나 주소로 바로 들어온 경우를 '뒤로 가기'와 구분한다 */
const FIRST_KEY: string = (typeof window !== 'undefined' && (window.history.state as { key?: string } | null)?.key) || 'default'

/**
 * 다른 페이지에서 '/about#upcoming' 으로 들어왔을 때, 내용(일정)을 다 그린 뒤 그 섹션으로 한 번 내려간다.
 * 뒤로 · 앞으로 가기로 돌아왔을 때는 내려가지 않는다: 보던 자리는 ScrollRestoration 이 되돌린다.
 * 페이지를 나눠 받고 일정을 비동기로 읽기 때문에, 처음 그릴 때는 아직 그 id 가 없을 수 있다.
 */
export function useHashScroll(ready: boolean) {
  const { hash, key } = useLocation()
  const back = useNavigationType() === 'POP' && key !== FIRST_KEY
  const done = useRef<string | null>(null)
  useEffect(() => {
    if (!ready || !hash || back || done.current === hash) return
    const el = document.getElementById(decodeURIComponent(hash.slice(1)))
    if (!el) return
    done.current = hash
    const id = requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(id)
  }, [ready, hash, back])
}
