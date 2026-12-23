import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { HOME_HERO } from '@/content/home'
import { fill } from '@/features/home/homeData'
import { useRecruitStatus } from '@/hooks/useRecruitStatus'
import { useToday } from '@/hooks/useToday'
import s from './pageEnd.module.css'

/**
 * 페이지 마지막 권유 (2026-12-23 새 디자인): 큰 제목 + 두 줄 + 지원 안내 버튼. 바로 아래 꼬리말과 한 면으로 이어진다.
 * {next} 는 다음 모집 기수. 모집 중이면 버튼이 '지원하기'로 바뀐다.
 * 지원하기 화면은 action 으로 제 버튼을 넣는다 (지원서 작성하기 · 인스타그램).
 * 아직 옮기지 않은 화면은 예전 JoinStrip 을 쓴다.
 */
export function PageEnd({ title, body, action }: { title: readonly string[]; body: readonly string[]; action?: ReactNode }) {
  const st = useRecruitStatus(useToday())
  const vars = { next: st.generation }
  return (
    <section className={`band soft ${s.end}`} aria-labelledby="page-end-title">
      <div className="container">
        <h2 id="page-end-title" className={s.title}>
          {title.map((line) => (
            <span key={line}>{fill(line, vars)}</span>
          ))}
        </h2>
        <p className={s.body}>
          {body.map((line) => (
            <span key={line}>{fill(line, vars)} </span>
          ))}
        </p>
        {action ?? (
          <Link className={`btn-primary ${s.cta}`} to="/recruits">
            {fill(st.state === 'open' ? HOME_HERO.applyOpen : HOME_HERO.apply, vars)}
          </Link>
        )}
      </div>
    </section>
  )
}
