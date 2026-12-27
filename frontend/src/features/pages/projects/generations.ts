import type { Project } from '@/domain/types'
import { exhibitRank } from './exhibit'
import { groupProjects, OTHER_PROGRAMS } from '../projectGroups'

/**
 * 아카이브 프로젝트의 기수 묶음: 기수마다 하나(3기 · 2기 · 1기) + 맨 끝 '기타'.
 * - 기타: 프로젝트가 하나뿐인 프로그램(챕터 웹사이트 · 봄 축제 웹사이트)을 기수와 상관없이 모은다.
 *   관리자에서 등록한 것은 프로그램이 없어 늘 기수로 묶는다.
 * 기수가 적히지 않은 프로젝트가 여러 개인 프로그램에 들면 같은 해에 가장 많이 나온 기수로 넣는다.
 * generations.test.ts 에 테스트.
 */

export interface GenTab {
  /** 주소 ?gen= 값: '3' · '2' · '1' · 'etc' */
  key: string
  /** 칩 글자: '3기' · '기타' */
  label: string
  /** 기수 묶음이면 기수, 기타면 null */
  gen: number | null
  /** 지금 열리는 서비스가 있는 것부터, 그다음은 이름순 */
  projects: Project[]
}

export const OTHER_TAB_KEY = 'etc'
export const OTHER_TAB_LABEL = '기타'

/** 해 → 기수: 기수가 적힌 프로젝트에서 그 해에 가장 많이 나온 기수 */
export function yearGenerations(projects: readonly Project[]): Map<number, number> {
  const counts = new Map<number, Map<number, number>>()
  for (const p of projects) {
    if (typeof p.generation !== 'number') continue
    const byGen = counts.get(p.year) ?? new Map<number, number>()
    byGen.set(p.generation, (byGen.get(p.generation) ?? 0) + 1)
    counts.set(p.year, byGen)
  }
  const out = new Map<number, number>()
  for (const [year, byGen] of counts) {
    const [gen] = [...byGen].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]
    out.set(year, gen)
  }
  return out
}

/** 프로젝트의 기수: 적힌 기수 → 같은 해의 기수 → 가장 가까운 해의 기수. 하나도 없으면 null */
export function generationOf(p: Pick<Project, 'generation' | 'year'>, years: ReadonlyMap<number, number>): number | null {
  if (typeof p.generation === 'number') return p.generation
  const same = years.get(p.year)
  if (same !== undefined) return same
  let best: { d: number; gen: number } | null = null
  for (const [year, gen] of years) {
    const d = Math.abs(year - p.year)
    if (!best || d < best.d || (d === best.d && gen > best.gen)) best = { d, gen }
  }
  return best?.gen ?? null
}

/** 볼거리 순서: 실제 화면과 열리는 서비스가 있는 것부터, 같으면 이름순 */
const byRank = (a: Project, b: Project) => exhibitRank(a) - exhibitRank(b) || a.name.localeCompare(b.name, 'ko')
/** 기타는 해가 섞이므로 최근 것부터 */
const byYear = (a: Project, b: Project) => b.year - a.year || a.name.localeCompare(b.name, 'ko')

/** 묶음: 최근 기수부터, 맨 끝에 기타 (기타에 들 프로젝트가 있을 때만) */
export function generationTabs(projects: readonly Project[]): GenTab[] {
  const other = groupProjects(projects.filter((p) => p.program)).find((g) => g.program === OTHER_PROGRAMS)
  const inOther = new Set(other?.projects ?? [])
  const rest = projects.filter((p) => !inOther.has(p))
  const years = yearGenerations(rest)
  const byGen = new Map<number, Project[]>()
  const etc: Project[] = [...inOther]
  for (const p of rest) {
    const gen = generationOf(p, years)
    if (gen === null) etc.push(p)
    else byGen.set(gen, [...(byGen.get(gen) ?? []), p])
  }
  const tabs: GenTab[] = [...byGen].sort((a, b) => b[0] - a[0]).map(([gen, list]) => ({ key: String(gen), label: `${gen}기`, gen, projects: list.sort(byRank) }))
  if (etc.length > 0) tabs.push({ key: OTHER_TAB_KEY, label: OTHER_TAB_LABEL, gen: null, projects: etc.sort(byYear) })
  return tabs
}

/** 프로젝트가 든 묶음 */
export const tabOfProject = (tabs: readonly GenTab[], projectId: string): GenTab | undefined => tabs.find((t) => t.projects.some((p) => p.id === projectId))

/** 주소의 '?gen=2' · '?gen=etc' → 있는 묶음이면 그 이름 */
export function parseTab(value: string | null, tabs: readonly GenTab[]): string | undefined {
  return value !== null && tabs.some((t) => t.key === value) ? value : undefined
}

export const GEN_PARAM = 'gen'
