import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { SITE } from '@/config/site'
import { HOME_HERO, HOME_PHOTOS } from '@/content/home'
import { photoById } from '@/content/photos'
import { CropPhoto, PhotoCaption } from '@/features/common/CropPhoto'
import { useAutoplay } from '@/hooks/useAutoplay'
import { useMediaQuery, useReducedMotion } from '@/hooks/useMediaQuery'
import { useRecruitStatus } from '@/hooks/useRecruitStatus'
import { useToday } from '@/hooks/useToday'
import { fill } from './homeData'
import { LogoWordmark } from './LogoWordmark'
import s from './homeHero.module.css'

const AUTO_MS = 4500
const PHOTOS = HOME_PHOTOS.filter((c) => photoById(c.photo))

/** 1 첫 화면: 이름 → 한 줄 → 버튼 하나 → 활동 사진 */
export function HomeHero({ member }: { member: boolean }) {
  const st = useRecruitStatus(useToday())
  const label = fill(st.state === 'open' ? HOME_HERO.applyOpen : HOME_HERO.apply, { next: st.generation })
  return (
    <section className={`container ${s.hero}`} aria-labelledby="hero-title">
      <h1 id="hero-title" className={s.title}>
        <LogoWordmark name={SITE.shortName} />
      </h1>
      <p className={s.lead}>
        {HOME_HERO.pitch.map((line) => (
          <span key={line}>{line} </span>
        ))}
      </p>
      <Link className={`btn-primary ${s.cta}`} to={member ? '/teams' : '/recruits'}>
        {member ? HOME_HERO.member : label}
      </Link>
      <PhotoStage />
    </section>
  )
}

/** 넓은 화면은 4.5초마다 겹쳐 바뀌고 멈출 수 있다. 폰은 첫 장만 */
function PhotoStage() {
  const phone = useMediaQuery('(max-width: 767px)')
  const reduce = useReducedMotion()
  const shown = phone ? PHOTOS.slice(0, 1) : PHOTOS
  const [i, setI] = useState(0)
  const [stopped, setStopped] = useState(false)
  const next = useCallback(() => setI((x) => (x + 1) % PHOTOS.length), [])
  useAutoplay(next, AUTO_MS, stopped || shown.length < 2)
  if (shown.length === 0) return null
  const at = phone ? 0 : i
  return (
    <div className={s.stage} role="group" aria-label={HOME_HERO.photosLabel}>
      {shown.map((c, k) => (
        <div key={c.photo} className={s.layer} data-on={k === at || undefined} aria-hidden={k !== at || undefined}>
          <CropPhoto crop={c} eager={k === 0} />
        </div>
      ))}
      <PhotoCaption photo={shown[at].photo} />
      {shown.length > 1 && !reduce && (
        <button type="button" className={s.pause} aria-label={stopped ? HOME_HERO.play : HOME_HERO.pause} onClick={() => setStopped((x) => !x)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={stopped ? 'M8 5l11 7-11 7z' : 'M9 6v12M15 6v12'} />
          </svg>
        </button>
      )}
    </div>
  )
}
