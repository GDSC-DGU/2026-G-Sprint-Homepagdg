import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import k from './applyBar.module.css'

/**
 * 폰 아래 고정 줄: 마감 시각과 지원 버튼. 모집 중에만 쓴다.
 * 첫 화면 버튼(top)이 위로 사라지면 나타나고, 마지막 권유의 버튼(end)이 화면에 들어오면 숨는다 (같은 버튼이 한 화면에 둘 보이지 않게).
 */
export function ApplyBar({ top, end, label, children }: { top: RefObject<HTMLElement | null>; end: RefObject<HTMLElement | null>; label: string; children: ReactNode }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const [a, b] = [top.current, end.current]
    if (!a || !b || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(() => setOn(a.getBoundingClientRect().bottom <= 0 && b.getBoundingClientRect().top > window.innerHeight))
    io.observe(a)
    io.observe(b)
    return () => io.disconnect()
  }, [top, end])
  if (!on) return null
  return (
    <div className={k.bar}>
      <p>{label}</p>
      {children}
    </div>
  )
}
