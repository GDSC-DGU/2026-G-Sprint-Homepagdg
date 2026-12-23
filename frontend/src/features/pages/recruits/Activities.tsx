import { SPRINT } from '@/config/site'
import { SEMINARS } from '@/content'
import { RECRUIT_ACTIVITIES } from '@/content/recruits'
import { CropPhoto, PhotoCaption } from '@/features/common/CropPhoto'
import { fill, isAfter } from '@/features/home/homeData'
import { koreanDate } from '@/lib/date'
import { keepHyphenated } from '@/lib/text'
import k from './activities.module.css'

const SEMINAR_GEN = Math.max(...SEMINARS.map((s) => s.generation))

/** 활동 여섯 가지: 사진 | 이름과 두 줄 */
export function Activities({ last, today }: { last: number; today: string }) {
  const { title, photo, items, demo } = RECRUIT_ACTIVITIES
  const vars = { last, demo: koreanDate(SPRINT.demoDay), when: isAfter(today, SPRINT.demoDay) ? demo.after : demo.before, seminarGen: SEMINAR_GEN, seminars: SEMINARS.length }
  return (
    <section id="activities" className="band soft" aria-labelledby="activities-title">
      <div className="container">
        <div className="band-head">
          <h2 id="activities-title" className="band-title">
            {title}
          </h2>
        </div>
        <div className={k.split}>
          <figure className={k.photo}>
            <CropPhoto crop={photo} />
            <PhotoCaption photo={photo.photo} />
          </figure>
          <ul className={k.rows}>
            {items.map((a) => (
              <li key={a.id} className={k.row}>
                <h3>{keepHyphenated(a.name)}</h3>
                <p>
                  {a.body.map((line) => (
                    <span key={line} data-end={/[.,]$/.test(line) || undefined}>
                      {fill(line, vars)}{' '}
                    </span>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
