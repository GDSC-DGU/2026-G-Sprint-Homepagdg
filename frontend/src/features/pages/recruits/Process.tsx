import { RECRUITING } from '@/content'
import type { RecruitStatus } from '@/content/recruitingStatus'
import { RECRUIT_PROCESS } from '@/content/recruits'
import { fill } from '@/features/home/homeData'
import { dotSpan } from './status'
import k from './process.module.css'

const LAST = [...RECRUITING.history].sort((a, b) => b.generation - a.generation)[0]
/** 대부분이 보는 일반 멤버 모집을 먼저, 나머지는 시작한 날 순서 */
const LAST_STEPS = LAST ? [...LAST.steps].sort((a, b) => Number(b.id === 'general') - Number(a.id === 'general') || a.start.localeCompare(b.start)) : []

/** 지난 모집 일정: 무엇을 | 언제 | 한 문장 */
function LastTime({ gen }: { gen: number }) {
  const { title, sub } = RECRUIT_PROCESS.last
  if (LAST_STEPS.length === 0) return null
  return (
    <section id="process" className="band soft" aria-labelledby="process-title">
      <div className="container">
        <div className="band-head">
          <h2 id="process-title" className="band-title">
            {fill(title, { last: LAST.generation })}
          </h2>
          <p className={`band-sub ${k.oneLine}`}>
            {sub.map((line) => (
              <span key={line}>
                {fill(line, { gen })}{' '}
              </span>
            ))}
          </p>
        </div>
        <ul className={k.rows}>
          {LAST_STEPS.map((s) => (
            <li key={s.id} className={k.row}>
              <b>{s.label}</b>
              <span className={k.when}>{dotSpan(s.start, s.end)}</span>
              <span className={k.note}>{s.note}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** 이번 모집 과정: 번호와 세로 선. 지원서를 받는 동안에는 첫 단계가 주황. 관리자에서 올린 포스터가 있으면 넓은 화면에서 옆에 보인다 */
function Steps({ st }: { st: RecruitStatus }) {
  const { title, steps } = RECRUIT_PROCESS.open
  const now = st.state === 'open' ? 0 : -1
  return (
    <section id="process" className="band soft" aria-labelledby="process-title">
      <div className="container">
        <div className="band-head">
          <h2 id="process-title" className={`band-title ${k.oneLine}`}>
            {title.map((line) => (
              <span key={line}>{line} </span>
            ))}
          </h2>
        </div>
        <div className={k.plan}>
          <ol className={k.steps}>
            {steps.map((s, i) => (
              <li key={s.name} className={k.step} aria-current={i === now ? 'step' : undefined}>
                <span className={k.no} aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3>{s.name}</h3>
                  <p className={k.stepWhen}>{fill(s.when, { span: st.deadline ? (st.opensAt ? dotSpan(st.opensAt, st.deadline) : `~${dotSpan(st.deadline)}`) : '모집 기간' })}</p>
                  <p>
                    {s.body.map((line) => (
                      <span key={line} className={k.line}>
                        {line}{' '}
                      </span>
                    ))}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {st.posterUrl && <img className={k.poster} src={st.posterUrl} alt={`${st.generation}기 모집 포스터`} loading="lazy" decoding="async" />}
        </div>
      </div>
    </section>
  )
}

/** 일정이 정해진 사이트 안 모집이면 이번 과정, 아니면 지난 모집 일정 */
export function Process({ st, steps }: { st: RecruitStatus; steps: boolean }) {
  return steps ? <Steps st={st} /> : <LastTime gen={st.generation} />
}
