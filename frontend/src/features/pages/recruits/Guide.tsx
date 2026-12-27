import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { RECRUITING } from '@/content'
import type { RecruitStatus } from '@/content/recruitingStatus'
import { RECRUIT_GUIDE } from '@/content/recruits'
import { Chevron } from '@/features/common/Glyphs'
import { fill } from '@/features/home/homeData'
import { koreanDate } from '@/lib/date'
import { dotSpan, endText, type FormPlace } from './status'
import k from './guide.module.css'

interface Row {
  id: string
  label: string
  value: string
  note?: ReactNode
}

function ProcessLink({ children }: { children: string }) {
  return (
    <Link className={k.more} to="#process">
      {children}
      <Chevron className={k.down} />
    </Link>
  )
}

/** 지원 안내 표의 줄. 모집 일정이 정해지면 '모집 기간'이, 모집 중이면 '모집 과정'이 들어온다 */
function guideRows(st: RecruitStatus, place: FormPlace): Row[] {
  const g = RECRUIT_GUIDE
  const open = st.state === 'open'
  const rows: Row[] = [{ id: 'who', ...g.who }]
  if (st.state !== 'unscheduled' && st.deadline) {
    const span = st.opensAt ? dotSpan(st.opensAt, st.deadline) : `~${dotSpan(st.deadline)}`
    rows.push({ id: 'period', label: g.period.label, value: span, note: fill(g.period[st.state], { start: st.opensAt ? koreanDate(st.opensAt) : '', end: endText(st) }) })
  }
  if (open && place === 'form') rows.push({ id: 'process', label: g.process.label, value: g.process.value, note: <ProcessLink>{g.process.link}</ProcessLink> })
  rows.push({ id: 'sessions', ...g.sessions })
  rows.push({ id: 'term', label: g.term.label, value: g.term.value, note: st.state === 'unscheduled' ? g.term.closed : fill(g.term.open, { gen: st.generation }) })
  if (!open || place !== 'none')
    rows.push({ id: 'how', label: g.how.label, value: g.how.value, note: open ? (place === 'form' ? g.how.open : g.how.outside) : st.state === 'ended' ? g.how.ended : g.how.closed })
  const last = [...RECRUITING.history].sort((a, b) => b.generation - a.generation)[0]
  const general = last?.steps.find((s) => s.id === 'general')
  if (st.state === 'unscheduled' && general)
    rows.push({ id: 'last', label: g.lastTime.label, value: fill(g.lastTime.value, { last: last.generation, span: dotSpan(general.start, general.end) }), note: <ProcessLink>{g.lastTime.link}</ProcessLink> })
  return rows
}

/** 지원 안내: 이름 | 값과 한 줄 (가운데 880 단) */
export function Guide({ st, place }: { st: RecruitStatus; place: FormPlace }) {
  return (
    <section id="guide" className="band" aria-labelledby="guide-title">
      <div className="container">
        <div className="band-head">
          <h2 id="guide-title" className="band-title">
            {RECRUIT_GUIDE.title}
          </h2>
        </div>
        <dl className={k.rows}>
          {guideRows(st, place).map((r) => (
            <div key={r.id} className={k.row}>
              <dt>{r.label}</dt>
              <dd>
                <span className={k.value}>{r.value}</span>
                {r.note && <span className={k.note}>{r.note}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
