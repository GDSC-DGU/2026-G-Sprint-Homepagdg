import { isPublicProject } from '@/content'
import { PROJECT_PAGE } from '@/content/archive'
import type { Project } from '@/domain/types'

/** 프로젝트 상세 주소 '/archive/<id>'. 예전 주소 '/archive?p=<id>' 는 ArchivePage 가 여기로 옮긴다 */
export const projectHref = (id: string) => `/archive/${encodeURIComponent(id)}`

export const OLD_PROJECT_PARAM = 'p'

/** 상세 화면의 바깥 링크: 지금 열리는 서비스 → 시연 영상 → GitHub (챕터 조직의 공개 저장소만). 첫 번째가 버튼이 된다 */
export function projectOutLinks(p: Pick<Project, 'url' | 'demo' | 'repo'>, isPublicRepo: (p: Pick<Project, 'repo'>) => boolean = isPublicProject): { href: string; label: string }[] {
  const { live, demo, demoN, repo } = PROJECT_PAGE.links
  return [
    ...(p.url ? [{ href: p.url, label: live }] : []),
    ...(p.demo ?? []).map((href, i) => ({ href, label: i === 0 ? demo : demoN.replace('{n}', String(i + 1)) })),
    ...(p.repo && isPublicRepo(p) ? [{ href: p.repo, label: repo }] : []),
  ]
}
