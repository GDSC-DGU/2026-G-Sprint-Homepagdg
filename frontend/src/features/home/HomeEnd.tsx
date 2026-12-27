import { Link } from 'react-router-dom'
import { HOME_END, HOME_HERO } from '@/content/home'
import { useRecruitStatus } from '@/hooks/useRecruitStatus'
import { useToday } from '@/hooks/useToday'
import { koreanDay } from '@/lib/date'
import { fill } from './homeData'
import s from './home.module.css'

const bracket = (side: 'left' | 'right') => <img className={s.bracket} src={`${import.meta.env.BASE_URL}brand/gdg-dgu-${side}.png`} alt="" width={124} height={137} />

/** 5 마지막 권유: 첫 화면의 꺾쇠를 다시 쓴 한 줄 + 지원 안내 버튼. 모집 상태에 따라 제목과 끝 문장이 바뀐다 */
export function HomeEnd() {
  const st = useRecruitStatus(useToday())
  const next = st.generation
  const day = st.state === 'soon' ? st.opensAt : st.state === 'open' ? st.deadline : undefined
  // 날짜가 있어야 하는 상태인데 비어 있으면 '정해지면 공지한다'로 (지어낸 날짜를 쓰지 않는다)
  const key = (st.state === 'soon' || st.state === 'open') && !day ? 'unscheduled' : st.state
  return (
    <section className={`band ${s.end}`} aria-labelledby="end-title">
      <div className="container">
        <h2 id="end-title" className={s.endTitle}>
          {bracket('left')}
          <span className={s.endWords}>
            {(st.state === 'ended' ? HOME_END.titleEnded : HOME_END.title).map((line) => (
              <span key={line}>{fill(line, { next })} </span>
            ))}
          </span>
          {bracket('right')}
        </h2>
        <p className={s.endStrong}>{HOME_END.strong}</p>
        <p className={s.endBody}>
          <span>{HOME_END.body}</span>
          {/* 서버에 모집 상태를 묻는 동안은 아직 모르는 것을 말하지 않는다 */}
          {!st.checking && <span>{fill(HOME_END.status[key], { next, date: day ? koreanDay(day) : '' })}</span>}
        </p>
        <Link className={`btn-primary ${s.endCta}`} to="/recruits">
          {fill(st.state === 'open' ? HOME_HERO.applyOpen : HOME_HERO.apply, { next })}
        </Link>
      </div>
    </section>
  )
}
