import { Link } from 'react-router-dom'
import { EVENTS } from '@/content'
import { HOME_SCHEDULE } from '@/content/home'
import { useSchedule } from '@/data/queries'
import { useToday } from '@/hooks/useToday'
import { koreanSpan } from '@/lib/date'
import { keepHyphenated } from '@/lib/text'
import { homeSchedule, scheduleNote } from './homeSchedule'
import s from './home.module.css'

/** 4 다가오는 일정 세 개. 하나도 없으면 구역을 그리지 않는다 */
export function HomeSchedule() {
  const today = useToday()
  const { data } = useSchedule()
  const list = homeSchedule(data ?? EVENTS, today, HOME_SCHEDULE.limit)
  if (list.length === 0) return null
  return (
    <section className="band soft" aria-labelledby="schedule-title">
      <div className="container">
        <div className="band-head">
          <h2 id="schedule-title" className="band-title">
            {HOME_SCHEDULE.title}
          </h2>
        </div>
        <ul className={s.days}>
          {list.map((e) => (
            <li key={e.id} className={s.day}>
              <p className={s.date}>{koreanSpan(e.date, e.endDate)}</p>
              <h3 className={s.dayTitle}>{keepHyphenated(e.title)}</h3>
              <p className={s.note}>
                {scheduleNote(e)
                  .split(/(?<=\.)\s/)
                  .map((line) => (
                    <span key={line}>{line}</span>
                  ))}
              </p>
            </li>
          ))}
        </ul>
        <div className="band-more">
          <Link className="btn-secondary" to="/about#upcoming">
            {HOME_SCHEDULE.more}
          </Link>
        </div>
      </div>
    </section>
  )
}
