import { SPRINT } from '@/config/site'
import { CHAPTER } from '@/content'
import { ARCHIVE_SPRINT } from '@/content/archive'
import type { Project } from '@/domain/types'
import { fill } from '@/features/home/homeData'
import { useToday } from '@/hooks/useToday'
import { keepHyphenated } from '@/lib/text'
import { countWord, sprintPhase } from '../community/about'
import { sprintSteps } from '../projects/sprint'
import s from './archive.module.css'

const { sprint } = CHAPTER
const STATE_TEXT = { done: '지난 단계', next: '지금 단계', later: '' } as const

/** 지금 기수의 G-Sprint: 제목과 여섯 단계. 그 기수의 프로젝트가 아카이브에 올라오면 그리지 않는다 */
export function SprintSection({ projects }: { projects: readonly Project[] }) {
  const today = useToday()
  const phase = sprintPhase(sprint, sprint.generation, today)
  if (phase === 'plain' || projects.some((p) => p.generation === sprint.generation)) return null
  const vars = { gen: sprint.generation, teams: countWord(sprint.teams), members: sprint.members }
  return (
    <section id="now" className={`band soft ${s.sprint}`} aria-labelledby="now-title">
      <div className="container">
        <div className="band-head">
          <h2 id="now-title" className="band-title">
            {ARCHIVE_SPRINT.title[phase].map((line) => (
              <span key={line}>{fill(line, vars)}</span>
            ))}
          </h2>
          <p className={`band-sub ${s.sprintSub}`}>
            {ARCHIVE_SPRINT.sub[phase].map((line) => (
              <span key={line}>{keepHyphenated(fill(line, vars))}</span>
            ))}
          </p>
        </div>
        <ol className={s.steps}>
          {sprintSteps(SPRINT.steps, today).map((st) => (
            <li key={st.label} className={s.step} data-state={st.state} aria-current={st.state === 'next' ? 'step' : undefined}>
              <p className={s.stepName}>{st.label}</p>
              <p className={s.stepWhen}>
                {st.when}
                {STATE_TEXT[st.state] && <span className="visually-hidden"> ({STATE_TEXT[st.state]})</span>}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
