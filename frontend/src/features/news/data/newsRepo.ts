import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useMemo } from 'react'
import { useAuth } from '@/features/auth/authContext'
import { createHttpNewsRepository } from './httpRepository'
import type { NewsRepository } from './repository'

/** 테스트는 Provider 로 가짜 구현을 넣는다 */
export const NewsRepoContext = createContext<NewsRepository | null>(null)

export function useNewsRepo(): NewsRepository {
  const given = useContext(NewsRepoContext)
  const { getAccessToken } = useAuth()
  return useMemo(() => given ?? createHttpNewsRepository({ baseUrl: import.meta.env.VITE_API_BASE ?? '/api', getAccessToken }), [given, getAccessToken])
}

/** 1분이 지나면 다시 부른다 (전역 기본 5분): 운영진이 올린 공지가 늦지 않게 보이도록 */
const FRESH = 60_000

export function useNews() {
  const repo = useNewsRepo()
  return useQuery({ queryKey: ['news', 'all'], queryFn: () => repo.all(), staleTime: FRESH })
}

export function useNewsPost(id: string) {
  const repo = useNewsRepo()
  return useQuery({ queryKey: ['news', 'post', id], queryFn: () => repo.get(id), staleTime: FRESH, retry: false })
}
