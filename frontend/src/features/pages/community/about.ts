import { ABOUT_GENERATIONS, type AboutGenerationText } from '@/content/about'
import { withoutStalePlans } from '@/content/plan'
import type { Generation, Project, ScheduleEvent } from '@/domain/types'
import { pickProjects } from '@/features/home/homeData'
import { generationTabs } from '../projects/generations'
import { pastEvents } from '../records'

/** 소개 화면 계산 (DOM 없음). about.test.ts 에 테스트 */

/** 고른 일정 탭은 주소 ?days=past 에 남는다. 다른 화면에서는 '/about#upcoming' · '/about?days=past#upcoming' 으로 바로 들어온다 */
export const DAYS_PARAM = 'days'

const WORDS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열']

/** 팀 수를 말로: 5 → '다섯'. 열을 넘으면 숫자 그대로 */
export const countWord = (n: number): string => WORDS[n] || String(n)

/** 'YYYY-MM' → '2025.9' */
const dotMonth = (ym: string) => `${ym.slice(0, 4)}.${+ym.slice(5, 7)}`

export type SprintPhase = 'making' | 'made' | 'plain'

/** 지금 기수의 팀 프로젝트가 어디까지 왔는지. 데모데이 날까지는 만드는 중. 다른 기수이거나 확인되지 않은 숫자면 plain */
export function sprintPhase(sprint: { generation: number; demoDay: string; verified: boolean } | undefined, generation: number | undefined, today: string): SprintPhase {
  if (!sprint?.verified || sprint.generation !== generation) return 'plain'
  return today <= sprint.demoDay ? 'making' : 'made'
}

/** 지금 기수의 지난 일정 (최근 것부터). 휴회와, 열렸는지 확인되지 않은 계획은 뺀다 */
export const pastSchedule = (events: readonly ScheduleEvent[], today: string, generation: number | undefined): ScheduleEvent[] =>
  pastEvents(withoutStalePlans(events, today), today).filter((e) => e.generation === generation)

export interface AboutGeneration extends Omit<AboutGenerationText, 'projects'> {
  /** '2025.9~2026.7' */
  period: string
  /** 그 기수의 Solution Challenge 프로젝트 수 */
  challenge: number
  /** 아카이브에서 그 기수를 열었을 때 나오는 프로젝트 수. 0 이면 링크를 그리지 않는다 */
  count: number
  projects: Project[]
}

/** 지난 기수 줄 (최근 기수부터). 지금 기수와, 아직 문구를 적지 않은 기수는 빠진다 */
export function aboutGenerations(gens: readonly Generation[], projects: readonly Project[], texts: readonly AboutGenerationText[] = ABOUT_GENERATIONS): AboutGeneration[] {
  const tabs = generationTabs(projects.filter((p) => p.status === 'done'))
  return gens
    .filter((g) => !g.current)
    .sort((a, b) => b.n - a.n)
    .flatMap((g) => {
      const text = texts.find((t) => t.n === g.n)
      if (!text) return []
      const own = tabs.find((t) => t.gen === g.n)?.rooms.flatMap((r) => r.projects) ?? []
      return [
        {
          ...text,
          period: g.start && g.end ? `${dotMonth(g.start)}~${dotMonth(g.end)}` : '',
          challenge: own.filter((p) => /^Solution Challenge\b/.test(p.program)).length,
          count: own.length,
          projects: pickProjects(own, text.projects, 3),
        },
      ]
    })
}
