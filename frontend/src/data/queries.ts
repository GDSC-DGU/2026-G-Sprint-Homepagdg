import { useQuery } from '@tanstack/react-query'
import type { Project } from '@/domain/types'
import { useRepositories } from './useRepositories'

/**
 * 서버 데이터 훅 (TanStack Query).
 * - 같은 key 는 한 번만 부르고 결과를 나눠 쓴다 (일정은 첫 화면 · 캘린더가 같이 씀)
 * - isPending(불러오는 중) · isError(실패) 를 화면이 구분해서 그린다. 빈 목록과 헷갈리지 않게
 * 실제 데이터는 Repository 가 가져오므로, mock ↔ http 를 바꿔도 이 파일은 그대로다.
 */
export const queryKeys = {
  schedule: ['schedule'] as const,
  projects: ['projects'] as const,
  project: (id: string) => ['projects', id] as const,
  seminars: ['seminars'] as const,
}

export function useSchedule() {
  const repos = useRepositories()
  return useQuery({ queryKey: queryKeys.schedule, queryFn: () => repos.schedule.list() })
}

export function useProjects() {
  const repos = useRepositories()
  return useQuery({ queryKey: queryKeys.projects, queryFn: () => repos.projects.list() })
}

/** 프로젝트 하나를 자세히 (관리자에서 등록한 것은 목록에 설명과 링크가 없다). card 는 받는 동안 보여 줄 목록의 값 */
export function useProject(id: string, card?: Project) {
  const repos = useRepositories()
  return useQuery({ queryKey: queryKeys.project(id), queryFn: () => repos.projects.get(id), placeholderData: card })
}

export function useSeminars() {
  const repos = useRepositories()
  return useQuery({ queryKey: queryKeys.seminars, queryFn: () => repos.seminars.list() })
}
