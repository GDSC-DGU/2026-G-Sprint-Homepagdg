import { Navigate, useSearchParams } from 'react-router-dom'
import { PLACE_BY_ID } from '@/config/places'
import { PROJECTS, SEMINARS } from '@/content'
import { ARCHIVE_TOP } from '@/content/archive'
import { useProjects, useSeminars } from '@/data/queries'
import { fill } from '@/features/home/homeData'
import { usePageTitle } from '@/hooks/usePageTitle'
import { ProjectsView } from './archive/ProjectsView'
import { SeminarsView } from './archive/SeminarsView'
import { SprintSection } from './archive/SprintSection'
import { useHashScroll } from './community/useHashScroll'
import { OLD_PROJECT_PARAM, projectHref } from './projects/links'
import s from './archive/archive.module.css'

type View = keyof typeof ARCHIVE_TOP.views
const VIEWS = Object.entries(ARCHIVE_TOP.views) as [View, string][]
const VIEW_PARAM = 'view'

/**
 * 아카이브 (/archive, 2026-12-23 새 디자인): 숫자 제목 → 프로젝트 | 세미나 고르기 → 고른 목록 → 지금 기수의 G-Sprint(옅은 회색).
 * 주소: ?view=seminars (없으면 프로젝트) · ?gen=2 · ?q=검색어. 보내면 같은 화면이 열린다.
 * 예전 주소 /archive?p=<id> (자세히 보기 창)는 프로젝트 상세 /archive/<id> 로 옮긴다.
 */
export function ArchivePage() {
  usePageTitle(PLACE_BY_ID.projects.label)
  const [params, setParams] = useSearchParams()
  const projects = (useProjects().data ?? PROJECTS).filter((p) => p.status === 'done')
  const seminars = useSeminars().data ?? SEMINARS
  useHashScroll(true)

  const old = params.get(OLD_PROJECT_PARAM)
  if (old) return <Navigate to={projectHref(old)} replace />

  const view: View = params.get(VIEW_PARAM) === 'seminars' ? 'seminars' : 'projects'
  const show = (next: View) => {
    if (next !== view) setParams(next === 'seminars' ? { [VIEW_PARAM]: next } : {}, { replace: true, preventScrollReset: true })
  }
  const gens = [...seminars.map((x) => x.generation), ...projects.flatMap((p) => p.generation ?? [])]
  const vars = { n: projects.length, talks: seminars.length, from: Math.min(...gens), to: Math.max(...gens) }

  return (
    <>
      <div className={`container ${s.top}`}>
        <div className="page-top">
          <h1 className="page-title">
            {ARCHIVE_TOP.title.map((line) => (
              <span key={line}>{fill(line, vars)} </span>
            ))}
          </h1>
          <p className={`page-lead ${s.lead}`}>
            {ARCHIVE_TOP.lead.map((line) => (
              <span key={line}>{fill(line, vars)} </span>
            ))}
          </p>
        </div>
        <div id="archive-views" role="group" aria-label="아카이브 보기" className={s.views}>
          {VIEWS.map(([key, label]) => (
            <button key={key} type="button" className={s.view} aria-pressed={key === view} onClick={() => show(key)}>
              {label}
            </button>
          ))}
        </div>
        {view === 'projects' ? <ProjectsView projects={projects} /> : <SeminarsView seminars={seminars} />}
      </div>
      <SprintSection projects={projects} />
    </>
  )
}
