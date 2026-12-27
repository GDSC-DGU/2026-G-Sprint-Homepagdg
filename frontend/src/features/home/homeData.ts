import type { Project } from '@/domain/types'

/** 홈과 다른 공개 화면이 같이 쓰는 계산 (DOM 없음, homeData.test.ts 에 테스트) */

/** 그날이 지났는지 (그날 당일은 아직 지나지 않음) */
export const isAfter = (today: string, day: string) => today > day

/** 템플릿의 {key} 를 값으로 바꾼다. 모르는 key 는 그대로 둔다 */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

const recent = (a: Project, b: Project) => b.year - a.year || (b.generation ?? 0) - (a.generation ?? 0) || a.name.localeCompare(b.name, 'ko')

/**
 * 홈 주장 제목의 숫자 ('팀으로 만들어 공개한 서비스 {n}개', '{sc}개는 Google Solution Challenge에서').
 * 받는 목록은 이미 공개 저장소가 있는 것만 (content isPublicProject). 진행 중인 프로젝트는 세지 않는다. 커밋 수는 쓰지 않는다.
 */
export function projectCounts(projects: readonly Pick<Project, 'status' | 'program'>[]): { done: number; solutionChallenge: number } {
  const done = projects.filter((p) => p.status === 'done')
  return { done: done.length, solutionChallenge: done.filter((p) => /^Solution Challenge\b/.test(p.program)).length }
}

const IMAGE_RANK: Record<string, number> = { screen: 0, promo: 1, mobile: 2, logo: 3, diagram: 4 }

/**
 * 홈에 걸 프로젝트 n개: 고른 id 순서대로, 없는 id · 완성되지 않은 것은 건너뛰고,
 * 모자라면 그림(화면 → 소개 → 로고)이 있고 설명이 있는 최근 프로젝트로 채운다.
 */
export function pickProjects(projects: readonly Project[], ids: readonly string[], n: number): Project[] {
  const byId = new Map(projects.map((p) => [p.id, p]))
  const picked = ids.map((id) => byId.get(id)).filter((p): p is Project => Boolean(p && p.status === 'done'))
  const rest = projects
    .filter((p) => p.status === 'done' && !picked.includes(p))
    .sort((a, b) => (IMAGE_RANK[a.cover?.kind ?? ''] ?? 9) - (IMAGE_RANK[b.cover?.kind ?? ''] ?? 9) || Number(Boolean(b.summary)) - Number(Boolean(a.summary)) || recent(a, b))
  return [...picked, ...rest].slice(0, n)
}

/** 화면에 실을 수 있는 멤버 회고: 공개 동의 기록이 있고 말이 비어 있지 않은 것만 */
export const isShowableVoice = (v: { quote: string; name: string; consent?: { date: string; by: string } | null }) =>
  Boolean(v.quote.trim() && v.name.trim() && v.consent?.date && v.consent.by)
