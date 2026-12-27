import { useRef, type PointerEvent, type ReactNode } from 'react'
import { RECRUIT_HERO } from '@/content/recruits'
import { CropPhoto, PhotoCaption } from '@/features/common/CropPhoto'
import k from './recruitHero.module.css'

/**
 * 지원하기 첫 화면 (4기 FE 박정은 안을 바탕으로): 검정 면 + 아래쪽 주황 빛, 큰 제목 → 소개와 모집 상태 → 버튼 하나 → 활동 사진.
 * 검정은 사진 중간에서 끝나고 다음 구역의 흰 면으로 이어진다. 머리말 글자는 data-band='dark' 를 보고 흰색이 된다.
 * 빛은 마우스가 있는 화면에서만 마우스 쪽으로 천천히 따라온다. transform 만 바꾸고, 동작 줄이기면 움직이지 않는다.
 */
export function RecruitHero({ title, lines, action }: { title: readonly string[]; lines: readonly string[]; action: ReactNode }) {
  const glow = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const follow = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || !glow.current) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = e.currentTarget.getBoundingClientRect()
    // 가운데 기준으로 마우스가 있는 쪽 (가로 · 세로 각각 -0.5 ~ 0.5)
    const x = (e.clientX - box.left) / box.width - 0.5
    const y = (e.clientY - box.top) / box.height - 0.5
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      glow.current?.style.setProperty('transform', `translate3d(${(x * 26).toFixed(1)}%, ${(y * 18).toFixed(1)}%, 0)`)
    })
  }
  const rest = () => {
    cancelAnimationFrame(frame.current)
    glow.current?.style.removeProperty('transform')
  }
  return (
    <section className={k.hero} data-band="dark" aria-labelledby="page-title" onPointerMove={follow} onPointerLeave={rest}>
      <div className={k.night} aria-hidden="true">
        <div ref={glow} className={k.glow} />
      </div>
      <div className={`container ${k.inner}`}>
        <h1 id="page-title" className={k.title}>
          {title.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </h1>
        <p className={k.lines}>
          {[RECRUIT_HERO.intro, ...lines].map((line) => (
            <span key={line}>{line} </span>
          ))}
        </p>
        {action}
        <figure className={k.photo}>
          <CropPhoto crop={RECRUIT_HERO.photo} eager />
          <PhotoCaption photo={RECRUIT_HERO.photo.photo} />
        </figure>
      </div>
    </section>
  )
}
