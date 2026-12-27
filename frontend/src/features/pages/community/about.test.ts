import { describe, expect, it } from 'vitest'
import { CHAPTER, EVENTS, GENERATIONS, PUBLIC_PROJECTS } from '@/content'
import { ABOUT_GENERATIONS } from '@/content/about'
import type { ScheduleEvent } from '@/domain/types'
import { aboutGenerations, countWord, pastSchedule, sprintPhase } from './about'

const PAGE = 'https://gdg.community.dev/events/details/x/'
const ev = (id: string, date: string, extra: Partial<ScheduleEvent> = {}): ScheduleEvent => ({ id, date, title: id, kind: 'session', place: 'community', generation: 4, source: PAGE, url: PAGE, ...extra })

describe('지금 기수의 팀 프로젝트', () => {
  const sprint = { generation: 4, demoDay: '2027-01-22', verified: true }
  it('데모데이 날까지 만드는 중, 다음 날부터 지난 말', () => {
    expect(sprintPhase(sprint, 4, '2026-12-23')).toBe('making')
    expect(sprintPhase(sprint, 4, '2027-01-22')).toBe('making')
    expect(sprintPhase(sprint, 4, '2027-01-23')).toBe('made')
  })
  it('기수가 바뀌었거나 확인되지 않은 숫자면 쓰지 않는다', () => {
    expect(sprintPhase(sprint, 5, '2026-12-23')).toBe('plain')
    expect(sprintPhase({ ...sprint, verified: false }, 4, '2026-12-23')).toBe('plain')
    expect(sprintPhase(undefined, 4, '2026-12-23')).toBe('plain')
  })
  it('팀 수는 말로', () => {
    expect(countWord(CHAPTER.sprint.teams)).toBe('다섯')
    expect(countWord(12)).toBe('12')
  })
})

describe('지난 일정', () => {
  it('지금 기수만 최근 것부터. 휴회와 확인되지 않은 계획은 뺀다', () => {
    const list = [
      ev('a', '2026-09-15'),
      ev('b', '2026-10-13'),
      ev('rest', '2026-10-20', { kind: 'rest' }),
      ev('plan', '2026-10-27', { url: undefined, source: '4기 운영 계획' }),
      ev('old', '2025-10-13', { generation: 3 }),
      ev('soon', '2027-01-22'),
    ]
    expect(pastSchedule(list, '2026-12-23', 4).map((e) => e.id)).toEqual(['b', 'a'])
  })
  it('실제 자료에도 지난 일정이 있다', () => {
    expect(pastSchedule(EVENTS, '2026-12-23', 4).length).toBeGreaterThan(0)
  })
})

describe('지난 기수', () => {
  const rows = aboutGenerations(GENERATIONS, PUBLIC_PROJECTS)
  it('지난 기수마다 적어 둔 문구가 있고, 최근 기수부터 보인다', () => {
    const past = GENERATIONS.filter((g) => !g.current).map((g) => g.n)
    expect(ABOUT_GENERATIONS.map((g) => g.n)).toEqual([...past].sort((a, b) => b - a))
    expect(rows.map((g) => g.n)).toEqual(ABOUT_GENERATIONS.map((g) => g.n))
  })
  it('기간과 프로젝트 수는 자료에서 온다', () => {
    expect(rows.map((g) => g.period)).toEqual(['2025.9~2026.7', '2024.9~2025.7', '2023.9~2024.7'])
    expect(rows.map((g) => [g.challenge, g.count])).toEqual([
      [6, 6],
      [7, 7],
      [9, 9],
    ])
  })
  it('골라 둔 프로젝트가 그 순서로 나온다', () => {
    expect(rows.map((g) => g.projects.map((p) => p.id))).toEqual(ABOUT_GENERATIONS.map((g) => [...g.projects]))
  })
  it('문구가 없는 기수는 그리지 않는다', () => {
    expect(aboutGenerations(GENERATIONS, PUBLIC_PROJECTS, [])).toEqual([])
  })
})
