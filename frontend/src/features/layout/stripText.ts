import { RECRUIT_STRIP } from '@/content/home'
import type { RecruitStatus } from '@/content/recruitingStatus'
import { fill } from '@/features/home/homeData'
import { koreanDate } from '@/lib/date'

/** 모집 중일 때 다른 화면 맨 위 한 줄. 모집 중이 아니면 null (recruits.test.ts 에 테스트) */
export function stripText(st: Pick<RecruitStatus, 'state' | 'generation' | 'deadline' | 'daysLeft'>): string | null {
  if (st.state !== 'open') return null
  const gen = st.generation
  if (st.daysLeft === 0) return fill(RECRUIT_STRIP.lastDay, { gen })
  return st.deadline ? fill(RECRUIT_STRIP.open, { gen, date: koreanDate(st.deadline) }) : fill(RECRUIT_STRIP.openNoDeadline, { gen })
}
