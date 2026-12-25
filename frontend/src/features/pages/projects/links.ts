import { isPublicProject } from '@/content'
import { PROJECT_PAGE } from '@/content/archive'
import type { Project } from '@/domain/types'

/** 프로젝트 상세 주소 '/archive/<id>'. 예전 주소 '/archive?p=<id>' 는 ArchivePage 가 여기로 옮긴다 */
export const projectHref = (id: string) => `/archive/${encodeURIComponent(id)}`

export const OLD_PROJECT_PARAM = 'p'

/** 상세 화면의 바깥 링크: 지금 열리는 서비스 → 시연 영상 → GitHub (챕터 조직의 공개 저장소만). 첫 번째가 버튼이 된다 */
export function projectOutLinks(p: Pick<Project, 'url' | 'demo' | 'repo' | 'links'>, isPublicRepo: (p: Pick<Project, 'repo'>) => boolean = isPublicProject): { href: string; label: string }[] {
  const { live, demo, demoN, repo } = PROJECT_PAGE.links
  if (p.links) return registeredLinks(p.links)
  return [
    ...(p.url ? [{ href: p.url, label: live }] : []),
    ...(p.demo ?? []).map((href, i) => ({ href, label: i === 0 ? demo : demoN.replace('{n}', String(i + 1)) })),
    ...(p.repo && isPublicRepo(p) ? [{ href: p.repo, label: repo }] : []),
  ]
}

const isRepo = (l: { url: string }) => /^https?:\/\/(www\.)?github\.com\//i.test(l.url)

/** 관리자에서 적은 링크: 적은 순서대로, GitHub 는 맨 뒤로. 자주 쓰는 이름은 위와 같은 말로 바꾼다 */
function registeredLinks(links: NonNullable<Project['links']>): { href: string; label: string }[] {
  const { live, demo, repo, other } = PROJECT_PAGE.links
  const label = (l: { label: string; url: string }) => (isRepo(l) && /github|깃허브|코드/i.test(l.label) ? repo : l.label === '서비스' ? live : l.label === '데모 영상' ? demo : other.replace('{name}', l.label))
  return [...links.filter((l) => !isRepo(l)), ...links.filter(isRepo)].map((l) => ({ href: l.url, label: label(l) }))
}
