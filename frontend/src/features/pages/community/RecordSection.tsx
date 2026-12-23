import { Link } from 'react-router-dom'
import { CHAPTER, GENERATIONS, PROJECTS, SEMINARS, isPublicProject } from '@/content'
import { ABOUT_RECORD } from '@/content/about'
import { photoById, photoCaption } from '@/content/photos'
import { useProjects } from '@/data/queries'
import type { Project } from '@/domain/types'
import { CropPhoto, PhotoCaption } from '@/features/common/CropPhoto'
import { fill, projectCounts } from '@/features/home/homeData'
import { assetUrl, projectCover } from '../projects/exhibit'
import { GEN_PARAM } from '../projects/generations'
import { sheetSearch } from '../projects/sheetLink'
import { aboutGenerations, type AboutGeneration } from './about'
import s from './about.module.css'

const SINCE = GENERATIONS.find((g) => g.n === 1)?.start?.slice(0, 4)
const SEMINAR_GEN = Math.max(...SEMINARS.map((x) => x.generation))
const { value: MEMBERS, asOf: MEMBERS_AT } = CHAPTER.members

/** 3 지금까지: 숫자 셋 + 지난 기수 (최근 기수부터) */
export function RecordSection() {
  const { data } = useProjects()
  const list = (data ?? PROJECTS).filter(isPublicProject)
  const { done, solutionChallenge } = projectCounts(list)
  const { seminars, projects, members } = ABOUT_RECORD.numbers
  const numbers = [
    { n: SEMINARS.length, unit: seminars.unit, label: fill(seminars.label, { gen: SEMINAR_GEN }) },
    { n: done, unit: projects.unit, label: projects.label },
    { n: MEMBERS, unit: members.unit, label: members.label, asOf: fill(members.asOf, { year: MEMBERS_AT.slice(0, 4), month: +MEMBERS_AT.slice(5, 7) }) },
  ]
  return (
    <section id="records" className="band" aria-labelledby="records-title">
      <div className="container">
        <div className="band-head">
          <h2 id="records-title" className="band-title">
            {fill(ABOUT_RECORD.title, { year: SINCE ?? '' })}
          </h2>
        </div>
        <ul className={s.numbers}>
          {numbers.map((x) => (
            <li key={x.label} className={s.number}>
              <p className={s.value}>
                {x.n}
                <span>{x.unit}</span>
              </p>
              <p className={s.label}>
                {x.label} {x.asOf && <span>{x.asOf}</span>}
              </p>
            </li>
          ))}
        </ul>
        <p className={s.challenge}>{fill(ABOUT_RECORD.challenge, { n: done, sc: solutionChallenge })}</p>
        <ol className={s.gens}>
          {aboutGenerations(GENERATIONS, list).map((g, i) => (
            <GenerationRow key={g.n} g={g} first={i === 0} />
          ))}
        </ol>
      </div>
    </section>
  )
}

/** 기수 한 줄. 넓은 화면은 글 | 프로젝트 둘(또는 활동 사진 한 장), 폰은 글 아래 옆으로 미는 줄 */
function GenerationRow({ g, first }: { g: AboutGeneration; first: boolean }) {
  const photo = g.photo && photoById(g.photo.photo)
  return (
    <li className={s.gen}>
      <div className={s.genText}>
        <h3 className={s.genName}>
          {g.n}기 <span>{g.period}</span>
        </h3>
        <p className={s.genTitle}>{g.title}</p>
        <p className={s.genBody}>
          {g.body}
          {g.challenge > 0 && <span>{fill(ABOUT_RECORD.generationChallenge, { n: g.challenge })}</span>}
        </p>
        {g.count > 0 && (
          <Link className={s.genMore} to={`/archive?${GEN_PARAM}=${g.n}`} aria-label={`${g.n}기 프로젝트 ${g.count}개 보기`}>
            <span>
              <i>{g.n}기 </i>프로젝트 {g.count}개<i> 보기</i>
            </span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        )}
      </div>
      <ul className={s.cells} data-first={first || undefined} data-photo={photo ? '' : undefined}>
        {g.photo && photo && (
          <li className={s.photoCell}>
            <div className={s.photo}>
              <CropPhoto crop={g.photo} />
              <PhotoCaption photo={photo.id} />
            </div>
            <p className={s.photoName}>{photoCaption({ ...photo, generation: undefined })}</p>
          </li>
        )}
        {g.projects.map((p) => (
          <li key={p.id} className={s.projectCell}>
            <Tile p={p} />
          </li>
        ))}
      </ul>
    </li>
  )
}

function Tile({ p }: { p: Project }) {
  const cover = projectCover(p)
  return (
    <Link className={s.tile} to={{ pathname: '/archive', search: sheetSearch(p.id) }}>
      {cover && <img src={assetUrl(cover.src)} alt="" width={cover.width} height={cover.height} loading="lazy" decoding="async" />}
      <h4 className={s.tileName}>{p.name}</h4>
      <p className={s.tileLine}>{p.tagline ?? p.summary}</p>
    </Link>
  )
}
