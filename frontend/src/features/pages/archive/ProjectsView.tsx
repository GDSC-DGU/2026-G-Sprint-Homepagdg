import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Project } from '@/domain/types'
import { Chips } from '@/features/common/Chips'
import { GEN_PARAM, generationTabs, parseTab } from '../projects/generations'
import { ProjectCard } from '../projects/ProjectCard'
import s from './archive.module.css'

/** 프로젝트: 기수 칩 → 그 기수의 카드 (세 칸, 폰 한 칸). 고른 기수는 주소 ?gen=2 · ?gen=etc, 없으면 가장 최근 기수 */
export function ProjectsView({ projects }: { projects: readonly Project[] }) {
  const [params, setParams] = useSearchParams()
  const tabs = useMemo(() => generationTabs(projects), [projects])
  const key = parseTab(params.get(GEN_PARAM), tabs) ?? tabs[0]?.key
  const tab = tabs.find((t) => t.key === key)
  if (!tab) return null
  return (
    <section aria-labelledby="projects-title">
      <h2 id="projects-title" className="visually-hidden">
        {tab.label} 프로젝트 {tab.projects.length}개
      </h2>
      <div className={s.gens}>
        <Chips label="기수" options={tabs.map((t) => ({ value: t.key, label: t.label }))} value={tab.key} onChange={(gen) => setParams({ [GEN_PARAM]: gen }, { replace: true, preventScrollReset: true })} />
      </div>
      <ul key={tab.key} className={`fade-in ${s.projects}`}>
        {tab.projects.map((p, i) => (
          <li key={p.id}>
            <ProjectCard project={p} eager={i < 3} />
          </li>
        ))}
      </ul>
    </section>
  )
}
