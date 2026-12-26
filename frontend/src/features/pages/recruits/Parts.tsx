import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { SPRINT } from '@/config/site'
import { PROJECTS, PUBLIC_PROJECTS } from '@/content'
import { RECRUIT_PARTS, type LogoCrop, type PartExample, type PartText } from '@/content/recruits'
import { useProjects } from '@/data/queries'
import type { Project } from '@/domain/types'
import { fill, isAfter } from '@/features/home/homeData'
import { assetUrl } from '@/features/pages/projects/exhibit'
import { projectHref } from '@/features/pages/projects/links'
import { exampleLogo, partExamples } from './partExamples'
import k from './parts.module.css'

/** 로고에서 필요한 부분만 잘라 보인다 (원본 픽셀 상자 → 틀 크기에 맞춘 %) */
function Logo({ project, crop }: { project: Project; crop: LogoCrop }) {
  const img = exampleLogo(project, crop)
  if (!img?.width || !img.height) return null
  const [x0, y0, x1, y1] = crop.box
  const [w, h] = [x1 - x0, y1 - y0]
  return (
    <span className={k.logo} style={{ '--w': `${crop.width}px`, '--r': `${crop.radius ?? 0}px`, aspectRatio: `${w} / ${h}` } as CSSProperties}>
      <img
        src={assetUrl(img.src)}
        alt=""
        width={img.width}
        height={img.height}
        loading="lazy"
        decoding="async"
        style={{ width: `${(img.width / w) * 100}%`, left: `${(-x0 / w) * 100}%`, top: `${(-y0 / h) * 100}%` }}
      />
    </span>
  )
}

function Examples({ part, items }: { part: PartText; items: readonly { example: PartExample; project: Project }[] }) {
  return (
    <ul className={k.examples} aria-label={`${part.name} 기술로 만든 지난 프로젝트`}>
      {items.map(({ example, project }) => (
        <li key={project.id}>
          <Link className={k.example} to={projectHref(project.id)}>
            <span className={k.logoBox}>
              <Logo project={project} crop={example.logo} />
            </span>
            <b>{project.name}</b>
            <span>{example.line}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** 파트 넷: 이름과 하는 일 | 그 파트의 기술로 만든 지난 프로젝트 셋 */
export function Parts({ last, today }: { last: number; today: string }) {
  const { title, sub, items, design } = RECRUIT_PARTS
  const { data } = useProjects()
  // 이번 기수 결과물이 아카이브에 올라간 뒤에만 '볼 수 있습니다'
  const ready = isAfter(today, SPRINT.demoDay) && (data ?? PROJECTS).some((p) => p.generation === last && p.status === 'done')
  return (
    <section id="parts" className="band" aria-labelledby="parts-title">
      <div className="container">
        <div className="band-head">
          <h2 id="parts-title" className="band-title">
            {fill(title, { last })}
          </h2>
          <p className="band-sub">
            {sub.map((line) => (
              <span key={line} className={k.line}>
                {line}{' '}
              </span>
            ))}
          </p>
        </div>
        <ul className={k.parts}>
          {items.map((part) => {
            const examples = partExamples(part, PUBLIC_PROJECTS)
            return (
              <li key={part.id} className={k.part}>
                <div>
                  <h3>{part.name}</h3>
                  <p>{part.role}</p>
                </div>
                {examples.length > 0 ? (
                  <Examples part={part} items={examples} />
                ) : (
                  <div className={k.none}>
                    <b>{design.title}</b>
                    <span>{fill(ready ? design.ready : design.later, { last })}</span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
