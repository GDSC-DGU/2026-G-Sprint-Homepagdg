import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EVENTS, GENERATIONS, PROJECTS, SEMINARS } from '@/content'
import { HOME_ACTIVITIES, type Activity, type ActivityStage } from '@/content/home'
import { CropPhoto, PhotoCaption } from '@/features/common/CropPhoto'
import { assetUrl, projectCover } from '@/features/pages/projects/exhibit'
import { fill } from './homeData'
import { eventWhere } from './homeSchedule'
import s from './activities.module.css'

const ITEMS: readonly Activity[] = HOME_ACTIVITIES.items
const CURRENT = GENERATIONS.find((g) => g.current)?.n
/** '3기까지 104번 발표했습니다' 의 두 값 */
const SEMINAR_VARS = { n: SEMINARS.length, gens: `${Math.max(...SEMINARS.map((x) => x.generation))}기까지` }

/**
 * 2 하는 일. 활동 이름을 누르면 설명이 펼쳐지고 옆(폰은 위)의 그림이 바뀐다. 늘 하나가 펼쳐져 있다.
 * 고른 활동만 주황으로 쓴다.
 */
export function Activities() {
  const [at, setAt] = useState(0)
  const stage = ITEMS[at].stage
  return (
    <section className={`band soft ${s.section}`} aria-labelledby="activities-title">
      <div className="container">
        <div className="band-head">
          <h2 id="activities-title" className="band-title">
            {HOME_ACTIVITIES.title.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </h2>
          <p className="band-sub">{HOME_ACTIVITIES.sub}</p>
        </div>
        <div className={s.grid}>
          <ul className={s.list}>
            {ITEMS.map((a, i) => {
              const on = i === at
              return (
                <li key={a.id}>
                  <h3>
                    <button type="button" className={s.name} aria-expanded={on} aria-controls={`act-${a.id}`} onClick={() => setAt(i)}>
                      {a.title}
                      {!on && (
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      )}
                    </button>
                  </h3>
                  <div id={`act-${a.id}`} hidden={!on} className={`fade-in ${s.detail}`}>
                    <p className={s.body}>
                      {a.body.map((line) => (
                        <span key={line}>{fill(line, SEMINAR_VARS)}</span>
                      ))}
                    </p>
                    <Link className={s.more} to={a.to}>
                      {a.action}
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className={s.stage}>
            {ITEMS.map((a, i) => (
              <div key={a.id} className={s.layer} data-on={i === at || undefined} aria-hidden={i !== at || undefined}>
                <Stage stage={a.stage} />
              </div>
            ))}
            {stage.kind === 'photo' && <PhotoCaption photo={stage.photo} side="right" />}
          </div>
        </div>
      </div>
    </section>
  )
}

function Stage({ stage }: { stage: ActivityStage }) {
  if (stage.kind === 'photo') return <CropPhoto crop={stage} />
  if (stage.kind === 'covers') {
    return (
      <div className={s.covers} role="img" aria-label={stage.label}>
        {stage.projects.map((ids) => (
          <div key={ids[0]} className={s.coverCol}>
            {ids.map((id) => {
              const cover = PROJECTS.filter((p) => p.id === id).map((p) => projectCover(p))[0]
              return cover && <img key={id} src={assetUrl(cover.src)} alt="" width={cover.width} height={cover.height} loading="lazy" decoding="async" />
            })}
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className={s.words}>
      {stage.items.map((w) => (
        <div key={w.title}>
          <p className={s.word}>{w.title}</p>
          <p className={s.wordBody}>
            {[w.body, eventWhere(EVENTS, w.events, w.generation ?? CURRENT, w.generation !== undefined)].filter(Boolean).map((line) => (
              <span key={line}>{line}</span>
            ))}
          </p>
        </div>
      ))}
    </div>
  )
}
