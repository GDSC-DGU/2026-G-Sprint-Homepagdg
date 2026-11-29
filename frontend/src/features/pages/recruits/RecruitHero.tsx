import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { Crumbs } from '@/features/dcamp/Crumbs'
import k from './recruitHero.module.css'

/**
 * 지원하기 첫 화면 (2026-11-12, BOAZ 리크루팅 참고): 검정 바탕 + 아래쪽 주황 빛, 가운데 큰 한 문장 → 짧은 소개 → 모집 상태 한 줄 → 버튼 하나.
 * 그라데이션 면 · 흐림은 쓰지 않는다 (DESIGN 2장). 빛은 소개 페이지 검정 머리(DarkHero)와 같은 토큰.
 * 화면 높이를 꽉 채우고, 문장은 화면 한가운데. 버튼('지원하기')을 누르면 바로 아래 지원서(#apply)로 내려간다.
 * 마우스를 따라오는 주황 빛 (2026-11-12): 마우스가 있는 화면에서만, 빛 한 덩이가 마우스 쪽으로 천천히(1.4초) 옮겨 간다.
 * transform 만 바꾸고(리렌더 없음, 다음 그림 때 한 번), 동작 줄이기면 움직이지 않는다.
 */
/**
 * 첫 화면 등장 (2026-11-28): 큰 문장이 줄마다 0.12초 간격으로 아래에서 떠오르고, 이어서 소개 → 상태 → 버튼이 차례로 나타난다.
 * title 을 줄 배열로 주면 줄마다 따로 떠오른다. 동작 줄이기면 처음부터 다 보인다 (recruitHero.module.css).
 */
export function RecruitHero({ trail, title, accent, intro, status, action }: { trail: readonly string[]; title: string | readonly string[]; accent?: string; intro: readonly ReactNode[]; status?: ReactNode; action?: ReactNode }) {
  const lines = typeof title === 'string' ? [title] : title
  const glow = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const heroRef = useRef<HTMLElement>(null)

  /**
   * 스크롤 (2026-11-29):
   *  - 아래 ↓ 안내는 조금이라도 내리면 사라진다 (data-scrolled)
   *  - 내려갈수록 가운데 글이 위로 밀리며 작아지고 흐려진다 (--p: 0 ~ 1, 첫 화면 높이 기준)
   * 동작 줄이기면 ↓ 만 사라지고 글은 그대로.
   */
  useEffect(() => {
    const hero = heroRef.current
    if (!hero) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const y = window.scrollY
        if (y > 24) hero.dataset.scrolled = 'true'
        else delete hero.dataset.scrolled
        if (!still) hero.style.setProperty('--p', Math.min(Math.max(y / hero.offsetHeight, 0), 1).toFixed(3))
      })
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => {
      window.removeEventListener('scroll', on)
      cancelAnimationFrame(raf)
    }
  }, [])

  const follow = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || !glow.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = e.currentTarget.getBoundingClientRect()
    // 가운데 기준으로 마우스가 있는 쪽 (가로 · 세로 각각 -0.5 ~ 0.5)
    const x = (e.clientX - box.left) / box.width - 0.5
    const y = (e.clientY - box.top) / box.height - 0.5
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      glow.current?.style.setProperty('transform', `translate3d(${(x * 60).toFixed(1)}%, ${(y * 50).toFixed(1)}%, 0)`)
    })
  }
  const rest = () => {
    cancelAnimationFrame(frame.current)
    glow.current?.style.removeProperty('transform')
  }
  return (
    <section ref={heroRef} className={`on-dark ${k.hero}`} data-band="dark" data-recruit-hero aria-labelledby="page-title" onPointerMove={follow} onPointerLeave={rest}>
      <div ref={glow} className={k.follow} aria-hidden="true" />
      <div className={`container ${k.inner}`}>
        <Crumbs trail={trail} tone="dark" />
        <div className={`${k.center} ${k.recede}`}>
          <h1 id="page-title" className={k.title} aria-label={lines.join(' ')}>
            {lines.map((line, i) => (
              <span key={i} className={k.line} style={{ '--d': `${i * 120}ms` } as CSSProperties} aria-hidden="true">
                <Letters text={line} accent={accent} />
                {i < lines.length - 1 && ' '}
              </span>
            ))}
          </h1>
          <div className={`${k.intro} ${k.rise}`} style={{ '--d': `${lines.length * 120 + 120}ms` } as CSSProperties}>
            {intro.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
          {status && (
            <p className={`${k.status} ${k.rise}`} style={{ '--d': `${lines.length * 120 + 240}ms` } as CSSProperties}>
              {status}
            </p>
          )}
          {action && (
            <div className={`${k.action} ${k.rise}`} style={{ '--d': `${lines.length * 120 + 360}ms` } as CSSProperties}>
              {action}
            </div>
          )}
        </div>
        {/* 스크롤 안내: 통통 튀다가 내리기 시작하면 사라진다 */}
        <span className={k.cue} aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </div>
    </section>
  )
}

/**
 * 큰 문장 글자 하나하나 (2026-11-28): 마우스가 지나가는 글자가 10px 튀어 오르며 주황이 되고, 양옆 글자도 조금 따라 올라 물결처럼 보인다.
 * 낱말은 한 덩어리(nowrap)라 줄바꿈이 낱말 가운데서 일어나지 않는다. accent 낱말(예: '5기')은 처음부터 주황.
 * 화면 읽기 프로그램은 h1 의 aria-label 로 문장을 한 번에 읽는다.
 */
function Letters({ text, accent }: { text: string; accent?: string }) {
  const at = accent ? text.indexOf(accent) : -1
  let pos = 0
  return (
    <>
      {text.split(' ').map((word, wi, words) => {
        const start = pos
        pos += word.length + 1
        return (
          <span key={wi}>
            <span className={k.word}>
              {Array.from(word).map((ch, ci) => {
                const idx = start + ci
                const on = at >= 0 && idx >= at && idx < at + accent!.length
                // 기수 숫자('5기'의 5)는 한 칸으로 묶어 1 → 5 로 넘긴다. 나머지 숫자 글자는 건너뛴다
                const lead = accent ? (accent.match(/^\d+/)?.[0] ?? '') : ''
                if (lead && idx === at) return <GenCount key={ci} to={Number(lead)} />
                if (lead && idx > at && idx < at + lead.length) return null
                return (
                  <span key={ci} className={k.char} data-accent={on || undefined}>
                    {ch}
                  </span>
                )
              })}
            </span>
            {wi < words.length - 1 && ' '}
          </span>
        )
      })}
    </>
  )
}

/**
 * 기수 숫자 넘기기 (2026-11-29): 첫 화면이 뜨면 1기 → 2기 → … → 5기 로 숫자가 빠르게 넘어가다 멈춘다 (마지막은 조금 느리게).
 * 그리는 값은 처음부터 끝 숫자라(스크립트 없음 · 동작 줄이기면 그대로), 넘기는 동안만 글자를 잠시 바꾼다.
 * 숫자가 바뀔 때마다 아래에서 올라온다 (transform · opacity).
 */
function GenCount({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || to <= 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const from = Math.max(1, to - 4)
    const timers: number[] = []
    el.textContent = String(from)
    let at = 500
    for (let n = from + 1; n <= to; n++) {
      const last = n === to
      timers.push(
        window.setTimeout(() => {
          el.textContent = String(n)
          el.animate?.([{ transform: 'translateY(55%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: last ? 420 : 160, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
        }, at),
      )
      at += last ? 0 : n >= to - 1 ? 230 : 160
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t))
      el.textContent = String(to)
    }
  }, [to])
  return (
    <span ref={ref} className={`${k.char} ${k.genNum} num`} data-accent>
      {to}
    </span>
  )
}
