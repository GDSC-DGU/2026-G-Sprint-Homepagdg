import { Link } from 'react-router-dom'
import { PROJECTS, isPublicProject } from '@/content'
import { HOME_PROJECTS } from '@/content/home'
import { useProjects } from '@/data/queries'
import { assetUrl, projectCover } from '@/features/pages/projects/exhibit'
import { sheetSearch } from '@/features/pages/projects/sheetLink'
import { fill, pickProjects, projectCounts } from './homeData'
import s from './home.module.css'

/** 3 서비스: 표지 네 장 (폰은 세 장). 누르면 아카이브의 그 프로젝트가 열린다 */
export function HomeProjects() {
  const { data } = useProjects()
  const list = (data ?? PROJECTS).filter(isPublicProject)
  const shown = pickProjects(list, HOME_PROJECTS.ids, HOME_PROJECTS.ids.length)
  if (shown.length === 0) return null
  const { done } = projectCounts(list)
  return (
    <section className="band" aria-labelledby="projects-title">
      <div className="container">
        <div className="band-head">
          <h2 id="projects-title" className="band-title">
            {HOME_PROJECTS.title.map((line) => (
              <span key={line}>{fill(line, { n: done })}</span>
            ))}
          </h2>
        </div>
        <ul className={s.projects}>
          {shown.map((p) => {
            const cover = projectCover(p)
            return (
              <li key={p.id}>
                <Link className={s.project} to={{ pathname: '/archive', search: sheetSearch(p.id) }}>
                  {cover && <img className={s.cover} src={assetUrl(cover.src)} alt="" width={cover.width} height={cover.height} loading="lazy" decoding="async" />}
                  <h3 className={s.projectName}>{p.name}</h3>
                  <p className={s.projectLine}>{p.tagline ?? p.summary}</p>
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="band-more">
          <Link className="btn-secondary" to="/archive">
            {HOME_PROJECTS.more}
          </Link>
        </div>
      </div>
    </section>
  )
}
