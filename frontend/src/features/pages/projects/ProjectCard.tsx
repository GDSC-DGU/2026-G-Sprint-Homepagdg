import { Link } from 'react-router-dom'
import type { Project } from '@/domain/types'
import { assetUrl, coverPosition, projectCover } from './exhibit'
import { projectHref } from './links'
import s from './projectCard.module.css'

/** 프로젝트 카드: 표지 → 이름 → 한 줄 → 사용 기술. 누르면 상세 화면. level 은 이름의 제목 단계 */
export function ProjectCard({ project: p, eager = false, level: Name = 'h3' }: { project: Project; eager?: boolean; level?: 'h2' | 'h3' }) {
  const cover = projectCover(p)
  return (
    <Link className={s.card} to={projectHref(p.id)}>
      {cover && <img className={s.cover} src={assetUrl(cover.src)} alt="" width={cover.width} height={cover.height} style={coverPosition(cover)} loading={eager ? 'eager' : 'lazy'} decoding="async" />}
      <Name className={s.name}>{p.name}</Name>
      <p className={s.line}>{p.tagline ?? p.summary}</p>
      {p.stack && p.stack.length > 0 && <p className={s.stack}>{p.stack.join(', ')}</p>}
    </Link>
  )
}
