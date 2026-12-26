import { describe, expect, it } from 'vitest'
import { voices } from '@/content/story'
import type { Project } from '@/domain/types'
import { fill, isAfter, isShowableVoice, pickProjects, projectCounts } from './homeData'

const pj = (id: string, extra: Partial<Project> = {}): Project => ({ id, name: id, program: 'Solution Challenge 2026', year: 2026, generation: 3, status: 'done', repo: `https://github.com/GDSC-DGU/${id}`, ...extra })

describe('시제와 문구 틀', () => {
  it('데모데이 당일까지는 아직, 다음 날부터 지난 일', () => {
    expect(isAfter('2026-12-29', '2026-12-29')).toBe(false)
    expect(isAfter('2026-12-30', '2026-12-29')).toBe(true)
    expect(isAfter('2026-10-18', '2026-12-29')).toBe(false)
  })

  it('{key} 를 값으로 바꾸고 모르는 key 는 그대로 둔다', () => {
    expect(fill('지금까지 {n}개 · {x}', { n: 23 })).toBe('지금까지 23개 · {x}')
  })
})

describe('프로젝트 수', () => {
  const p = (program: string, status: Project['status'] = 'done') => ({ program, status })

  it('완성된 것만 세고, 그중 Solution Challenge 에서 만든 수를 따로 센다', () => {
    const list = [p('Solution Challenge 2026'), p('Solution Challenge 2025 APAC'), p('챕터 웹사이트'), p('G-Sprint', 'in-progress'), p('동국대 봄 축제')]
    expect(projectCounts(list)).toEqual({ done: 4, solutionChallenge: 2 })
  })

  it('목록이 비어 있으면 0', () => {
    expect(projectCounts([])).toEqual({ done: 0, solutionChallenge: 0 })
  })
})

describe('프로젝트와 사람 고르기', () => {
  const cover = (kind: 'screen' | 'logo' | 'promo') => ({ src: 'x.webp', alt: 'x', kind, width: 1, height: 1, source: 'https://github.com/GDSC-DGU/x', teamCleared: false })
  const list = [
    pj('a', { cover: cover('logo'), summary: 'a' }),
    pj('b', { cover: cover('screen'), summary: 'b' }),
    pj('c', { summary: 'c' }),
    pj('d', { cover: cover('promo'), summary: 'd', year: 2025, generation: 2 }),
    pj('wip', { status: 'in-progress' }),
  ]

  it('고른 순서대로, 없는 id 는 건너뛰고, 모자라면 그림 있는 것부터 채운다', () => {
    expect(pickProjects(list, ['c', 'zzz', 'wip'], 3).map((p) => p.id)).toEqual(['c', 'b', 'd'])
    expect(pickProjects(list, [], 10).map((p) => p.id)).toEqual(['b', 'd', 'a', 'c'])
  })

  it('사람: 동의 기록이 있고 말이 비어 있지 않은 것만 싣는다', () => {
    const v = { id: 'x', quote: '화요일마다 다른 풀이를 봤습니다.', name: '김○○', part: 'Backend', generation: 4, consent: { date: '2026-11-03', by: '4기 Organizer' } }
    expect(isShowableVoice(v)).toBe(true)
    expect(isShowableVoice({ ...v, quote: '  ' })).toBe(false)
    expect(isShowableVoice({ ...v, consent: { date: '', by: '' } })).toBe(false)
    expect(isShowableVoice({ ...v, consent: null })).toBe(false)
  })
})

describe('멤버 회고 (content/story.ts)', () => {
  it('모두 공개 동의 기록이 있다 (지어낸 후기 금지)', () => {
    for (const v of voices) expect(isShowableVoice(v), v.id).toBe(true)
  })

  it('끝맺음을 한 말투로 맞추지 않는다 (원문 그대로), 아홉 사람 모두 굵은 한 줄이 있다', () => {
    const endings = new Set(voices.map((v) => (v.quote.trim().endsWith('습니다.') ? '습니다' : 'other')))
    expect(endings.size).toBe(2)
    // headline 이 없는 회고는 싣지 않는다 (4기 Organizer 2026-11-06)
    for (const v of voices) expect(v.headline?.trim(), v.id).toBeTruthy()
    expect(voices.map((v) => v.id)).not.toContain('retro-kim-gyuri')
  })
})
