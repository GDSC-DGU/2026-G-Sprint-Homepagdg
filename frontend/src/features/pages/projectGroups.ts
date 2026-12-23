import type { Project } from '@/domain/types'

/**
 * 프로젝트를 프로그램 · 연도별로 묶기 (기수 묶음은 projects/generations.ts 가 이것으로 만든다).
 * projectGroups.test.ts 에 테스트.
 */

/**
 * 묶음 제목용 프로그램 이름: 이름 안의 연도는 뗀다 (제목 옆에 연도를 따로 쓰므로).
 * 'Solution Challenge 2025' → 'Solution Challenge', 'Solution Challenge 2025 (APAC)' → 'Solution Challenge (APAC)'
 */
export function programName(p: Pick<Project, 'program' | 'year'>): string {
  const name = p.program
    .replace(new RegExp(`(^|\\s)${p.year}(?=\\s|$)`), ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return name || p.program
}

/** 프로젝트가 하나뿐인 프로그램은 모두 이 이름으로 모은다 */
export const OTHER_PROGRAMS = '그 밖의 프로젝트'

export interface ProjectGroup {
  key: string
  program: string
  /** '그 밖의 프로젝트' 는 여러 해가 섞이므로 null. 이때 연도는 카드마다 적는다 */
  year: number | null
  projects: Project[]
}

const byName = (a: Project, b: Project) => a.name.localeCompare(b.name, 'ko')

/**
 * 프로그램 · 연도별 묶음. 최근 연도부터, 같은 해는 큰 묶음부터, 묶음 안은 이름순.
 * 프로젝트가 하나뿐인 묶음은 맨 뒤 '그 밖의 프로젝트' 하나로 모아 (최근 연도 → 이름순)
 * 제목 하나에 카드 한 장인 줄이 생기지 않게 한다.
 */
export function groupProjects(projects: readonly Project[]): ProjectGroup[] {
  const map = new Map<string, ProjectGroup>()
  for (const p of projects) {
    const program = programName(p)
    const key = `${p.year}-${program}`
    const group = map.get(key) ?? { key, program, year: p.year, projects: [] }
    group.projects.push(p)
    map.set(key, group)
  }
  const all = [...map.values()]
  const many = all.filter((g) => g.projects.length > 1)
  const singles = all.filter((g) => g.projects.length === 1).flatMap((g) => g.projects)
  many.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || b.projects.length - a.projects.length || a.program.localeCompare(b.program, 'ko'))
  for (const g of many) g.projects.sort(byName)
  if (singles.length === 0) return many
  singles.sort((a, b) => b.year - a.year || byName(a, b))
  return [...many, { key: 'other', program: OTHER_PROGRAMS, year: null, projects: singles }]
}
