import { describe, expect, it } from 'vitest'
import type { Project } from '@/domain/types'
import { OTHER_PROGRAMS, groupProjects, programName } from './projectGroups'

const pj = (name: string, program: string, year: number, extra: Partial<Project> = {}): Project => ({
  id: name,
  name,
  program,
  year,
  status: 'done',
  ...extra,
})

describe('programName', () => {
  it('이름 안의 연도 낱말만 뗀다', () => {
    expect(programName({ program: 'Solution Challenge 2025', year: 2025 })).toBe('Solution Challenge')
    expect(programName({ program: 'Solution Challenge 2025', year: 2024 })).toBe('Solution Challenge 2025')
    expect(programName({ program: 'G-Sprint', year: 2026 })).toBe('G-Sprint')
    expect(programName({ program: '2025', year: 2025 })).toBe('2025')
    expect(programName({ program: 'Solution Challenge 2025 (APAC)', year: 2025 })).toBe('Solution Challenge (APAC)')
    expect(programName({ program: 'GDG 20255', year: 2025 })).toBe('GDG 20255')
  })
})

describe('groupProjects', () => {
  it('최근 연도부터, 이름에 연도가 있든 없든 같은 프로그램으로 묶는다', () => {
    const groups = groupProjects([
      pj('나', 'Solution Challenge 2024', 2024),
      pj('다', 'Solution Challenge 2024', 2024),
      pj('B', 'Solution Challenge 2025', 2025),
      pj('A', 'Solution Challenge', 2025),
      pj('S1', 'SDGs 프로젝트', 2026),
      pj('S2', 'SDGs 프로젝트', 2026),
    ])
    expect(groups.map((g) => `${g.program} · ${g.year}`)).toEqual(['SDGs 프로젝트 · 2026', 'Solution Challenge · 2025', 'Solution Challenge · 2024'])
    expect(groups[1].projects.map((p) => p.name)).toEqual(['A', 'B'])
  })

  it('하나뿐인 묶음은 해와 상관없이 맨 뒤 한 묶음으로 모은다 (최근 연도 → 이름순)', () => {
    const groups = groupProjects([
      pj('축제', '동국대 봄 축제', 2025),
      pj('사이트', '챕터 웹사이트', 2025),
      pj('X', 'Solution Challenge 2025', 2025),
      pj('Y', 'Solution Challenge 2025', 2025),
      pj('옛 사이트', '챕터 웹사이트', 2024),
    ])
    expect(groups.map((g) => `${g.program} · ${g.year} · ${g.projects.length}`)).toEqual(['Solution Challenge · 2025 · 2', `${OTHER_PROGRAMS} · null · 3`])
    expect(groups[1].projects.map((p) => p.name)).toEqual(['사이트', '축제', '옛 사이트'])
  })

  it('하나뿐인 것이 없으면 그 밖의 묶음도 없다', () => {
    const groups = groupProjects([pj('a', 'A', 2025), pj('b', 'A', 2025)])
    expect(groups.map((g) => g.program)).toEqual(['A'])
  })

  it('같은 해에는 큰 묶음부터', () => {
    const groups = groupProjects([pj('a', 'B 프로그램', 2025), pj('b', 'B 프로그램', 2025), pj('c', 'A 프로그램', 2025), pj('d', 'A 프로그램', 2025), pj('e', 'A 프로그램', 2025)])
    expect(groups.map((g) => g.program)).toEqual(['A 프로그램', 'B 프로그램'])
  })

  it('빈 목록', () => {
    expect(groupProjects([])).toEqual([])
  })
})
