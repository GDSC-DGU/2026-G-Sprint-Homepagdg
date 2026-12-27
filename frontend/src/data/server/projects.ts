import { GENERATIONS } from '@/content'
import type { Project, ProjectImage } from '@/domain/types'
import { HttpError } from '../http/httpRepositories'

/**
 * 운영진이 관리자 페이지에서 등록해 공개한 프로젝트 (VITE_PROJECTS=live). 명세: docs/api/openapi.yaml PRJ-001 · 002.
 * 1~3기의 프로젝트는 content/projects.json 에 그대로 두고(4기 Organizer 결정 2026-12-25), 여기서 받은 것을 앞에 더한다
 * (snapshot/snapshotRepositories.ts).
 */
export interface ServerProjects {
  /** API-PRJ-001: 모두 (50개씩 나눠 받는다). 설명 · 이미지 · 팀원 · 링크는 없다 */
  list(): Promise<Project[]>
  /** API-PRJ-002: 하나를 자세히. 없거나 비공개면 null */
  get(id: string): Promise<Project | null>
}

const PAGE_SIZE = 50

interface SummaryDto {
  projectId: string
  thumbnailUrl: string | null
  title: string
  summary: string | null
  cohort: string | null
}
interface DetailDto extends SummaryDto {
  description: string | null
  images: { imageUrl: string; displayOrder: number }[]
  members: string[]
  links: { label: string; url: string }[]
}

const LATEST = GENERATIONS[GENERATIONS.length - 1]
/** 만든 해: 서버가 주지 않아 그 기수가 시작한 해로 (정렬과 검색에만 쓴다) */
const yearOf = (generation: number | undefined) => Number((GENERATIONS.find((g) => g.n === generation)?.start ?? LATEST.start ?? '').slice(0, 4)) || new Date().getFullYear()

/** 화면이 16:9 로 잘라 보여 주는 그림. 서버가 크기를 주지 않아 그 비율로 적는다 */
const image = (src: string, alt: string): ProjectImage => ({ src, alt, kind: 'screen', width: 1280, height: 720, source: src, teamCleared: true })

function toProject(p: SummaryDto): Project {
  const generation = Number(p.cohort)
  const known = Number.isInteger(generation) && generation > 0 ? generation : undefined
  return {
    id: p.projectId,
    name: p.title,
    ...(p.summary && { tagline: p.summary, summary: p.summary }),
    program: '',
    year: yearOf(known),
    ...(known && { generation: known }),
    status: 'done',
    registered: true,
    ...(p.thumbnailUrl && { cover: image(p.thumbnailUrl, `${p.title} 대표 이미지`) }),
  }
}

const toDetail = (p: DetailDto): Project => ({
  ...toProject(p),
  ...(p.description?.trim() && { detail: p.description.trim() }),
  ...(p.images.length > 0 && { images: [...p.images].sort((a, b) => a.displayOrder - b.displayOrder).map((x, i) => image(x.imageUrl, `${p.title} 이미지 ${i + 1}`)) }),
  ...(p.members.length > 0 && { members: p.members }),
  // 주소 칸에 다른 것이 들어 있어도 누를 수 있는 것은 웹 주소뿐
  ...(p.links.length > 0 && { links: p.links.filter((l) => /^https?:\/\//i.test(l.url)) }),
})

export function createServerProjects(baseUrl = '/api', fetcher: typeof fetch = (...args) => fetch(...args)): ServerProjects {
  const read = async <T>(path: string): Promise<T> => {
    const url = `${baseUrl}/v1${path}`
    const res = await fetcher(url, { headers: { Accept: 'application/json' } })
    if (!res.ok) throw new HttpError(res.status, url)
    const json = (await res.json()) as { success?: boolean; data?: T }
    if (json.success !== true || !json.data) throw new HttpError(res.status, url)
    return json.data
  }
  return {
    list: async () => {
      const all: Project[] = []
      for (let page = 0, pages = 1; page < pages; page++) {
        const d = await read<{ content: SummaryDto[]; totalPages: number }>(`/projects?page=${page}&size=${PAGE_SIZE}`)
        all.push(...d.content.map(toProject))
        pages = d.totalPages
      }
      return all
    },
    get: async (id) => {
      try {
        return toDetail(await read<DetailDto>(`/projects/${encodeURIComponent(id)}`))
      } catch (e) {
        if (e instanceof HttpError && e.status === 404) return null
        throw e
      }
    },
  }
}
