import { useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { CHAPTER, EVENTS, GENERATIONS } from '@/content'
import { ABOUT_NOW } from '@/content/about'
import { useSchedule } from '@/data/queries'
import { Chips } from '@/features/common/Chips'
import { fill } from '@/features/home/homeData'
import { homeSchedule, scheduleNote } from '@/features/home/homeSchedule'
import { useToday } from '@/hooks/useToday'
import { koreanDate, koreanSpan } from '@/lib/date'
import { keepHyphenated } from '@/lib/text'
import { DAYS_PARAM, countWord, pastSchedule, sprintPhase } from './about'
import { useHashScroll } from './useHashScroll'
import s from './about.module.css'

const CURRENT = GENERATIONS.find((g) => g.current)?.n ?? GENERATIONS[GENERATIONS.length - 1].n
const SPRINT = CHAPTER.sprint
const TABS = [
  { value: 'next', label: ABOUT_NOW.tabs.next },
  { value: 'past', label: ABOUT_NOW.tabs.past },
] as const
type Tab = (typeof TABS)[number]['value']

/** 2 지금 기수: 팀 수와 사람 수 + 일정 (다가오는 것 · 지난 것) */
export function NowSection() {
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const [all, setAll] = useState(false)
  const { data } = useSchedule()
  useHashScroll(true)

  const events = data ?? EVENTS
  const phase = sprintPhase(SPRINT, CURRENT, today)
  const vars = { gen: CURRENT, members: SPRINT.members, teams: countWord(SPRINT.teams), date: koreanDate(SPRINT.demoDay) }
  const sub = fill(ABOUT_NOW.sub[phase], vars)

  const tab: Tab = params.get(DAYS_PARAM) === 'past' ? 'past' : 'next'
  const list = tab === 'past' ? pastSchedule(events, today, CURRENT) : homeSchedule(events, today, Infinity)
  // 검색에서 지난 일정을 눌러 들어오면 접지 않고 모두 보인다
  const shown = all || (tab === 'past' && hash) ? list : list.slice(0, ABOUT_NOW.limit)
  const pick = (next: Tab) => {
    setAll(false)
    setParams(next === 'past' ? { [DAYS_PARAM]: 'past' } : {}, { replace: true, preventScrollReset: true })
  }

  return (
    <section className="band soft" aria-labelledby="now-title">
      <div className="container">
        <div className="band-head">
          <h2 id="now-title" className="band-title">
            {ABOUT_NOW.title[phase].map((line) => (
              <span key={line}>{fill(line, vars)}</span>
            ))}
          </h2>
          {sub && <p className="band-sub">{keepHyphenated(sub)}</p>}
        </div>
        <div id="upcoming" className={s.schedule}>
          {phase !== 'plain' && <h3 className={s.scheduleTitle}>{fill(ABOUT_NOW.schedule, vars)}</h3>}
          <Chips label={fill(ABOUT_NOW.schedule, vars)} options={TABS} value={tab} onChange={pick} />
          {list.length === 0 ? (
            <p className={s.empty}>{tab === 'past' ? ABOUT_NOW.emptyPast : ABOUT_NOW.emptyNext}</p>
          ) : (
            <ul key={tab} className={`fade-in ${s.days}`}>
              {shown.map((e) => {
                // 지난 일정에는 앞으로의 말('평가합니다')을 쓰지 않고 장소만
                const note = tab === 'past' ? e.venue : scheduleNote(e)
                return (
                  <li key={e.id} className={s.day}>
                    <p className={s.date}>{koreanSpan(e.date, e.endDate)}</p>
                    <div>
                      <h4 className={s.dayTitle}>{keepHyphenated(e.title)}</h4>
                      {note && <p className={s.note}>{note}</p>}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {shown.length < list.length && (
            <div className="band-more">
              <button type="button" className="btn-secondary" onClick={() => setAll(true)}>
                {fill(ABOUT_NOW.more, { n: list.length - shown.length })}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
