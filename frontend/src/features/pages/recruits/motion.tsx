import { useEffect, useRef, type RefObject } from 'react'
import r from '../recruits.module.css'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * 맨 위 진행 막대 (2026-11-29): 페이지를 내린 만큼 화면 맨 위의 얇은 주황 막대가 왼쪽에서 차오른다 (scaleX).
 * 주황 = 지금 기수 색. 동작 줄이기여도 위치를 알려 주는 정보라 그대로 보이되, 부드럽게 따라가는 움직임만 끈다(CSS).
 */
export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight
        const p = max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0
        bar.current?.style.setProperty('transform', `scaleX(${p.toFixed(4)})`)
      })
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
      cancelAnimationFrame(raf)
    }
  }, [])
  return <div ref={bar} className={r.progress} aria-hidden="true" />
}

/**
 * 섹션 제목 아래 짧은 주황 줄 (2026-11-29): root 안의 h2 가 화면에 들어오면 data-ul 을 달아 줄이 왼쪽에서 그어진다.
 * 가운데 정렬 제목은 줄도 가운데(data-ul="center"). 스크립트가 없거나 동작 줄이기면 처음부터 그어져 있다(CSS).
 */
export function useTitleUnderlines(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current
    if (!el) return
    const titles = [...el.querySelectorAll<HTMLElement>('h2')]
    titles.forEach((h) => {
      h.dataset.ulWait = getComputedStyle(h).textAlign === 'center' ? 'center' : 'start'
    })
    if (typeof IntersectionObserver === 'undefined' || still()) {
      titles.forEach((h) => (h.dataset.ul = 'on'))
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          ;(e.target as HTMLElement).dataset.ul = 'on'
          io.unobserve(e.target)
        }
      },
      { rootMargin: '0px 0px -15% 0px' },
    )
    titles.forEach((h) => io.observe(h))
    return () => io.disconnect()
  }, [root])
}

/**
 * 스크롤에 맞춰 글자가 차오르는 문장 (2026-11-29, 인재상 제목):
 * 문장 윗변이 화면 아래 85% 에 왔을 때 0 → 화면 40% 에 왔을 때 모든 글자가 밝아진다 (글자마다 opacity).
 * 화면 읽기 프로그램은 부모의 aria-label 로 문장을 한 번에 읽는다. 동작 줄이기면 처음부터 다 밝다.
 */
export function useScrollFill(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const chars = [...el.querySelectorAll<HTMLElement>('[data-ch]')]
    if (still()) return
    // 스크립트가 돌 때만 옅게 시작한다 (없으면 처음부터 다 보인다)
    el.dataset.fill = 'on'
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const top = el.getBoundingClientRect().top
        const vh = window.innerHeight
        const p = Math.min(Math.max((vh * 0.85 - top) / (vh * 0.45), 0), 1)
        const n = Math.round(p * chars.length)
        chars.forEach((c, i) => {
          if (i < n) c.dataset.lit = 'on'
          else delete c.dataset.lit
        })
      })
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
      cancelAnimationFrame(raf)
      delete el.dataset.fill
    }
  }, [ref])
}
