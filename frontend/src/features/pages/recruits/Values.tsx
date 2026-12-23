import { useEffect, useRef, useState } from 'react'
import { RECRUIT_VALUES } from '@/content/recruits'
import k from './values.module.css'

type ValueId = (typeof RECRUIT_VALUES.items)[number]['id']

/** 차례로 깜박이는 점들 */
function Dots({ className, at, r, step }: { className: string; at: readonly (readonly [number, number])[]; r: number; step: number }) {
  return at.map(([cx, cy], i) => <circle key={`${cx}-${cy}`} className={className} style={{ animationDelay: `${(i * step).toFixed(2)}s` }} cx={cx} cy={cy} r={r} />)
}

/** 자유 = 종이비행기, 열정 = 불꽃, 끈기 = 깃발을 꽂은 산 */
function ValueIcon({ id }: { id: ValueId }) {
  return (
    <svg className={k.icon} viewBox="0 12 120 90" aria-hidden="true" focusable="false">
      {id === 'freedom' && (
        <>
          <Dots className={k.trail} at={[[12, 97], [20, 91], [28, 86], [37, 84], [46, 87], [55, 89]]} r={2} step={0.2} />
          <g className={k.plane}>
            <path d="M44 62 96 36 84 88 66 72Z" />
            <path d="M66 72 96 36" />
            <path d="M66 72v15l9-7" />
          </g>
          <path className={k.cloud} d="M24 45a6 6 0 0 1 11-4 5.5 5.5 0 0 1 9 4Z" />
          <path className={k.cloudBack} d="M72 24a5.5 5.5 0 0 1 10-3 5 5 0 0 1 8 3Z" />
        </>
      )}
      {id === 'passion' && (
        <>
          <g className={k.flame}>
            <path d="M60 18c4 14 22 22 22 44a22 22 0 0 1-44 0c0-12 8-18 11-27 3 7 6 10 9 12 2-11-1-19 2-29Z" />
          </g>
          <g className={k.flameIn}>
            <path d="M60 56c3 6 10 9 10 17a10 10 0 0 1-20 0c0-6 5-9 10-17Z" />
          </g>
          <path className={k.ground} d="M42 97h36" />
          <Dots className={k.spark} at={[[35, 42], [86, 33], [91, 50]]} r={2.2} step={0.6} />
        </>
      )}
      {id === 'grit' && (
        <>
          <path d="M14 94 46 44l14 20 10-14 36 44Z" />
          <Dots className={k.step} at={[[33, 86], [43, 79], [38, 71], [46, 64], [46, 55]]} r={2.2} step={0.3} />
          <path d="M46 44V16" />
          <g className={k.flag}>
            <path d="M46 16h24l-7 7 7 7H46" />
          </g>
          <path className={k.ground} d="M6 101h108" />
        </>
      )}
    </svg>
  )
}

/** 인재상. 그림은 처음 화면에 들어올 때 한 번(5초 안) 움직이고, 마우스를 올리면 다시 움직인다. 동작 줄이기면 멈춰 있다 */
export function Values() {
  const list = useRef<HTMLUListElement>(null)
  const [play, setPlay] = useState(false)
  useEffect(() => {
    const el = list.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    let timer = 0
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        io.disconnect()
        setPlay(true)
        timer = window.setTimeout(() => setPlay(false), 5000)
      },
      { threshold: 0.35 },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      window.clearTimeout(timer)
    }
  }, [])
  return (
    <section id="values" className="band soft" aria-labelledby="values-title">
      <div className="container">
        <div className="band-head">
          <h2 id="values-title" className="band-title">
            {RECRUIT_VALUES.title.map((line) => (
              <span key={line}>{line} </span>
            ))}
          </h2>
        </div>
        <ul ref={list} className={k.values} data-play={play || undefined}>
          {RECRUIT_VALUES.items.map((v) => (
            <li key={v.id} className={k.value}>
              <ValueIcon id={v.id} />
              <div>
                <h3>{v.name}</h3>
                <p>
                  {v.body.map((line) => (
                    <span key={line}>{line} </span>
                  ))}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
