import { describe, expect, it } from 'vitest'
import { PUBLIC_PROJECTS } from '@/content'
import type { Project } from '@/domain/types'
import { generationOf, generationTabs, parseTab, tabOfProject, yearGenerations } from './generations'

const pj = (id: string, program: string, year: number, generation?: number, extra: Partial<Project> = {}): Project => ({ id, name: id, program, year, generation, status: 'done', ...extra })

describe('프로젝트의 기수 묶음', () => {
  it('기수가 없는 프로젝트는 같은 해의 기수로, 같은 해가 없으면 가장 가까운 해의 기수로', () => {
    const years = yearGenerations([pj('a', 'X', 2024, 1), pj('b', 'X', 2025, 2), pj('c', 'X', 2025, 2)])
    expect(generationOf({ year: 2025 }, years)).toBe(2)
    expect(generationOf({ year: 2026 }, years)).toBe(2)
    expect(generationOf({ year: 2023 }, years)).toBe(1)
    expect(generationOf({ year: 2025, generation: 5 }, years)).toBe(5)
    expect(generationOf({ year: 2025 }, new Map())).toBeNull()
  })

  it('최근 기수부터, 하나뿐인 프로그램은 기수와 상관없이 맨 끝 기타로 (최근 해부터)', () => {
    const tabs = generationTabs([
      pj('a1', 'Solution Challenge 2024', 2024, 1),
      pj('a2', 'Solution Challenge 2024', 2024, 1),
      pj('w1', '챕터 웹사이트', 2024, 1),
      pj('b1', 'Solution Challenge 2025', 2025, 2),
      pj('b2', 'Solution Challenge 2025', 2025, 2),
      pj('f', '봄 축제', 2025, 2),
      pj('w2', '챕터 웹사이트', 2025),
    ])
    expect(tabs.map((t) => [t.key, t.label, t.projects.map((p) => p.id)])).toEqual([
      ['2', '2기', ['b1', 'b2']],
      ['1', '1기', ['a1', 'a2']],
      ['etc', '기타', ['f', 'w2', 'w1']],
    ])
    expect(tabOfProject(tabs, 'w1')?.key).toBe('etc')
    expect(tabOfProject(tabs, '없음')).toBeUndefined()
    expect(parseTab('2', tabs)).toBe('2')
    expect(parseTab('9', tabs)).toBeUndefined()
    expect(parseTab(null, tabs)).toBeUndefined()
  })

  it('지금 열리는 서비스가 있는 것부터, 그다음은 이름순', () => {
    const tabs = generationTabs([pj('나', 'S 2026', 2026, 3), pj('가', 'S 2026', 2026, 3), pj('다', 'S 2026', 2026, 3, { url: 'https://x.dev' })])
    expect(tabs[0].projects.map((p) => p.id)).toEqual(['다', '가', '나'])
  })

  it('실제 자료: 묶음을 모두 더하면 공개 프로젝트 수와 같다', () => {
    const tabs = generationTabs(PUBLIC_PROJECTS)
    expect(tabs.map((t) => t.key)).toEqual(['3', '2', '1', 'etc'])
    expect(tabs.reduce((n, t) => n + t.projects.length, 0)).toBe(PUBLIC_PROJECTS.length)
  })
})
