import { Link, useParams } from 'react-router-dom'
import { PLACE_BY_ID } from '@/config/places'
import { PROJECTS_LIVE } from '@/config/site'
import { PROJECTS } from '@/content'
import { PROJECT_PAGE } from '@/content/archive'
import { useProject, useProjects } from '@/data/queries'
import type { Project } from '@/domain/types'
import { fill } from '@/features/home/homeData'
import { LoadState } from '@/features/teams/parts'
import { usePageTitle } from '@/hooks/usePageTitle'
import { assetUrl, coverPosition, projectCover } from './exhibit'
import { GEN_PARAM, generationTabs, tabOfProject } from './generations'
import { projectOutLinks } from './links'
import { ProjectCard } from './ProjectCard'
import s from './projectPage.module.css'

/** 폰은 두 칸에 네 개, 넓은 화면은 세 칸에 세 개 (넷째는 CSS 가 숨긴다) */
const OTHERS = 4

/** 프로젝트 상세 (/archive/<id>, 2026-12-23 새 디자인): 이름과 한 문장 → 표지 | 설명 · 바깥 링크 · 만든 사람과 기술 → 같은 기수의 다른 프로젝트 */
export function ProjectPage() {
  const { projectId = '' } = useParams()
  const { data } = useProjects()
  const done = (data ?? PROJECTS).filter((p) => p.status === 'done')
  const project = done.find((p) => p.id === projectId)
  if (PROJECTS_LIVE && (!project || project.registered)) return <Registered key={projectId} id={projectId} card={project} done={done} />
  return <Found p={project} done={done} />
}

/** 관리자에서 등록한 프로젝트: 목록에는 이름과 한 줄만 있어 자세한 것을 따로 받는다. 목록에서 왔으면 그동안 아는 것(card)부터 보여 준다 */
function Registered({ id, card, done }: { id: string; card?: Project; done: readonly Project[] }) {
  const project = useProject(id, card)
  return project.data === undefined ? <Waiting query={project} /> : <Found p={project.data ?? undefined} done={done} />
}

function Waiting({ query }: { query: ReturnType<typeof useProject> }) {
  usePageTitle(PLACE_BY_ID.projects.label)
  return (
    <div className={`container ${s.page}`}>
      <Back to="/archive" />
      <div className={s.state}>
        <h1 className="visually-hidden">{PROJECT_PAGE.facts.program}</h1>
        <LoadState query={query} lines={2} text={PROJECT_PAGE.load} />
      </div>
    </div>
  )
}

function Found({ p, done }: { p?: Project; done: readonly Project[] }) {
  usePageTitle(p?.name ?? PROJECT_PAGE.missing[0])
  return p ? <Detail key={p.id} p={p} done={done} /> : <Missing />
}

function Back({ to }: { to: string }) {
  return (
    <Link className={s.back} to={to}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      {PROJECT_PAGE.back}
    </Link>
  )
}

function Detail({ p, done }: { p: Project; done: readonly Project[] }) {
  const tabs = generationTabs(done)
  const tab = tabOfProject(tabs, p.id)
  const same = p.generation ? done.filter((x) => x.id !== p.id && x.generation === p.generation) : []
  // 같은 기수는 아카이브에 걸린 순서로. 기수를 모르거나 혼자면 최근 기수부터
  const order = tabs.flatMap((t) => t.projects)
  const others = order.filter((x) => (same.length > 0 ? same.includes(x) : x.id !== p.id)).slice(0, OTHERS)
  const cover = projectCover(p)
  const [main, ...more] = projectOutLinks(p)
  const text = p.detail ?? (p.tagline ? undefined : p.summary)
  const { facts } = PROJECT_PAGE
  const rows = [
    // 이름과 기술 이름이 줄 끝에서 갈라지지 않게
    { label: facts.members, value: p.members?.map(unbroken) },
    { label: facts.stack, value: p.stack?.map(unbroken) },
    { label: /Challenge/.test(p.program) ? facts.contest : facts.program, value: p.program ? [p.program] : undefined },
    { label: facts.generation, value: p.generation ? [`${p.generation}기`] : undefined },
  ].filter((r) => r.value && r.value.length > 0)
  return (
    <article className={`container ${s.page}`}>
      <Back to={tab ? `/archive?${GEN_PARAM}=${tab.key}` : '/archive'} />
      <h1 className={s.title}>
        {p.name.replace(/\s*\(.*\)$/, '')}
        {p.tagline && <span>{p.tagline.replace(/\.$/, '')}</span>}
      </h1>
      <div className={s.body}>
        {cover && <img className={s.cover} src={assetUrl(cover.src)} alt={cover.alt} width={cover.width} height={cover.height} style={coverPosition(cover)} decoding="async" />}
        <div className={s.side}>
          {text && <p className={s.text}>{text}</p>}
          {main && (
            <div className={s.links} data-many={more.length > 1 || undefined}>
              <OutLink className="btn-secondary" {...main} />
              {more.length > 0 && (
                <div className={s.moreLinks}>
                  {more.map((l) => (
                    <OutLink key={l.href} className={s.more} {...l} />
                  ))}
                </div>
              )}
            </div>
          )}
          <dl className={s.facts}>
            {rows.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd>{r.value!.join(', ')}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {p.registered && p.images && (
        <ul className={s.images} aria-label={PROJECT_PAGE.images}>
          {p.images.map((x) => (
            <li key={x.src}>
              <img src={assetUrl(x.src)} alt={x.alt} loading="lazy" decoding="async" />
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <section className={s.others} aria-labelledby="others-title">
          <div className="band-head">
            <h2 id="others-title" className="band-title">
              {same.length > 0 ? fill(PROJECT_PAGE.others, { gen: p.generation! }) : PROJECT_PAGE.othersAny}
            </h2>
          </div>
          <ul className={s.grid}>
            {others.map((x) => (
              <li key={x.id}>
                <ProjectCard project={x} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}

const unbroken = (s: string) => s.replaceAll(' ', '\u00a0')

function OutLink({ href, label, className }: { href: string; label: string; className: string }) {
  return (
    <a className={className} href={href} target="_blank" rel="noreferrer">
      {label}
      <span className="visually-hidden"> (새 창)</span>
    </a>
  )
}

function Missing() {
  const [title, lead, action] = PROJECT_PAGE.missing
  return (
    <div className={`container page-top ${s.missing}`}>
      <h1 className="page-title">{title}</h1>
      <p className="page-lead">{lead}</p>
      <Link className="btn-secondary" to="/archive">
        {action}
      </Link>
    </div>
  )
}
