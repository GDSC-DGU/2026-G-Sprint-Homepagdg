import { useQuery } from '@tanstack/react-query'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'

/** 운영진 목록: 면접관 고르기(활성만)와 저장된 면접관의 이름 */
export function useAdmins() {
  const repos = useAdminRepos()
  const query = { role: 'ADMIN' as const, page: 1, pageSize: 100 }
  const list = useQuery({ queryKey: adminKeys.section('users', 'list', query), queryFn: () => repos.users.list(query) })
  const all = list.data?.items ?? []
  return { loading: list.isPending, error: list.error, all, active: all.filter((u) => u.isActive), nameOf: (id: string) => all.find((u) => u.userId === id)?.name ?? '운영진' }
}
