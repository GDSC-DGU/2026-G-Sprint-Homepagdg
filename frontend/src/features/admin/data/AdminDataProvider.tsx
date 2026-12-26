import { useQueryClient } from '@tanstack/react-query'
import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { queryKeys } from '@/data/queries'
import { AuthContext } from '@/features/auth/authContext'
import { ADMIN_APPLICANTS_LIVE, ADMIN_BOARDS_LIVE, ADMIN_MAILS_LIVE, ADMIN_PROJECTS_LIVE, ADMIN_RECRUIT_LIVE, ADMIN_USERS_LIVE } from '../sample'
import { AdminDataContext, type AdminDataValue } from './adminDataContext'
import { createSessionStore } from './auth/session'
import { createHttpBoardsRepository } from './boards/httpRepository'
import { createHttpUploadRepository } from './common/httpUploads'
import { createHttpProjectsRepository } from './projects/httpRepository'
import { adminKeys, adminMeKey } from './queryKeys'
import { createHttpRecruitRepository } from './recruit/httpRepository'
import { createMockAdminRepositories } from './repositories'
import { browserSessionStorage, createAdminStore } from './store'
import { createHttpUsersRepository } from './users/httpRepository'

/**
 * 관리자 화면의 데이터 연결 (의존성 주입, 공개 사이트 RepositoryProvider 와 같은 생각).
 * - 지금은 예시 저장소: 메모리 + sessionStorage store 위의 mock repos
 * - store 가 바뀌면 ['admin'] 쿼리를 모두 다시 부른다 → 저장 · 삭제 뒤 목록 · 대시보드가 저절로 새로 그려진다
 * - 서버가 생긴 구역은 여기서 http 저장소로 바꿔 끼운다 (docs/ADMIN.md 3절). 지금은 게시판(VITE_ADMIN_BOARDS=live), 프로젝트(VITE_PROJECTS=live), 모집(VITE_ADMIN_RECRUIT=live, 지원자는 VITE_ADMIN_APPLICANTS=live, 메일은 VITE_ADMIN_MAILS=live), 사용자(VITE_ADMIN_USERS=live)
 * 테스트 · 미리보기는 value 로 직접 넣을 수 있다.
 */
export function AdminDataProvider({ value, children }: { value?: AdminDataValue; children: ReactNode }) {
  const queryClient = useQueryClient()
  // 공개 사이트 로그인의 access token (AuthProvider 의 getAccessToken 은 바뀌지 않는 함수라 처음 것을 그대로 쓴다)
  const getAccessToken = useContext(AuthContext)?.getAccessToken
  const [own] = useState(() => {
    // 관리자 쿼리 기본값 (자식 쿼리가 시작하기 전에 정해야 해서 여기서): 예시 데이터는 곧바로 바뀌므로 캐시를 오래 믿지 않고,
    // 실패(권한 · 없음)는 다시 시도하지 않는다
    queryClient.setQueryDefaults(adminKeys.all, { staleTime: 0, retry: false, refetchOnWindowFocus: false })
    queryClient.setQueryDefaults(adminMeKey, { staleTime: Infinity, retry: false, refetchOnWindowFocus: false })
    const storage = browserSessionStorage()
    const store = createAdminStore({ storage })
    const session = createSessionStore(storage)
    const http = { baseUrl: import.meta.env.VITE_API_BASE ?? '/api', getAccessToken: () => getAccessToken?.() ?? null }
    const refresh =
      (...sections: ('boards' | 'dashboard' | 'projects' | 'recruit' | 'users')[]) =>
      () => {
        for (const section of sections) void queryClient.invalidateQueries({ queryKey: adminKeys.section(section) })
      }
    // 같은 탭의 공개 아카이브도 새로 받게
    const refreshProjects = () => {
      refresh('projects')()
      void queryClient.invalidateQueries({ queryKey: queryKeys.projects })
    }
    const boards = ADMIN_BOARDS_LIVE ? createHttpBoardsRepository({ ...http, onChange: refresh('boards', 'dashboard') }) : undefined
    const repos = createMockAdminRepositories({ store, session, boards })
    if (ADMIN_BOARDS_LIVE) repos.uploads = createHttpUploadRepository(http, repos.uploads)
    if (ADMIN_PROJECTS_LIVE) repos.projects = createHttpProjectsRepository({ ...http, onChange: refreshProjects })
    if (ADMIN_RECRUIT_LIVE) repos.recruit = createHttpRecruitRepository({ ...http, applicants: ADMIN_APPLICANTS_LIVE, mails: ADMIN_MAILS_LIVE, onChange: refresh('recruit') })
    if (ADMIN_USERS_LIVE) repos.users = createHttpUsersRepository({ ...http, onChange: refresh('users') })
    return { store, repos }
  })
  const store = value?.store ?? own.store
  const repos = value?.repos ?? own.repos

  useEffect(() => {
    return store.subscribe(() => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.all })
    })
  }, [queryClient, store])

  const ctx = useMemo<AdminDataValue>(
    () =>
      value ?? {
        store,
        repos,
        resetExampleData: async () => {
          store.reset()
          // 계정 상태(관리 유형 · 활성)도 처음으로 돌아가므로 로그인한 관리자를 다시 읽는다
          await queryClient.invalidateQueries({ queryKey: adminMeKey })
        },
      },
    [value, store, repos, queryClient],
  )

  return <AdminDataContext.Provider value={ctx}>{children}</AdminDataContext.Provider>
}
