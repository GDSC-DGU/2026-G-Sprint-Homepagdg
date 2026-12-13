import { createContext, useContext, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { PROTOTYPE } from '@/config/site'
import { useAuth } from '@/features/auth/authContext'
import type { TeamsRepository } from './repository'
import { createSampleTeamsRepository } from './sampleRepository'
import type { ListQuery, PostInput, PostUpdate, Viewer } from './types'

/**
 * 백엔드 API 가 생기기 전에는 예시 저장소(sampleRepository: 이 탭의 메모리, 새로고침하면 처음으로)를 쓴다.
 * TEAMS_SAMPLE 이면 화면 위에 '예시 화면' 안내가 붙고 머리 안내판이 '준비 중'을 말한다.
 * 프로토타입 보기(config/site.ts 의 PROTOTYPE: 개발 화면 · 휴대폰 미리보기)에서는 운영 중인 것처럼 안내 없이 보인다.
 * 백엔드가 생기면: http 구현을 만들어 아래 TEAMS_REPO 를 바꾸고, TEAMS_SAMPLE 을 false 로.
 */
export const TEAMS_SAMPLE = !PROTOTYPE
/**
 * 글이 예시 저장소에서 오는지 (백엔드 전에는 늘 그렇다). 프로토타입 보기(PROTOTYPE)에서도 '예시 글' 안내 한 줄은 붙인다:
 * 지어낸 글이 실제 멤버 글처럼 보이지 않게 (docs/CONTENT.md '지어낸 예시 글' 원칙, AI 티 점검 2026-11-05)
 */
export const TEAMS_SAMPLE_DATA = true // 백엔드(http 구현)로 바꾸면 false

const TEAMS_REPO: TeamsRepository = createSampleTeamsRepository()

/** 테스트는 Provider 로 가짜 구현을 넣는다 */
export const TeamsRepoContext = createContext<TeamsRepository>(TEAMS_REPO)
export const useTeamsRepo = () => useContext(TeamsRepoContext)

export const teamsKeys = {
  all: ['teams'] as const,
  list: (q: ListQuery) => ['teams', 'list', q] as const,
  summary: ['teams', 'summary'] as const,
  /** 글 하나. isMine 이 보는 사람마다 달라 '나'의 id 까지 열쇠에 넣는다 (로그인 · 로그아웃하면 다시 부른다) */
  post: (id: string, viewerId?: string | null) => ['teams', 'post', id, viewerId ?? null] as const,
  /** 그 글의 모든 '나' (조회수를 바꿀 때) */
  postAll: (id: string) => ['teams', 'post', id] as const,
  comments: (id: string) => ['teams', 'comments', id] as const,
}

/** 게시판은 자주 바뀌어서 30초가 지나면 다시 부른다 (전역 기본 5분) */
const FRESH = 30_000

export function useTeamsList(q: ListQuery) {
  const repo = useTeamsRepo()
  return useQuery({ queryKey: teamsKeys.list(q), queryFn: () => repo.list(q), staleTime: FRESH, placeholderData: keepPreviousData })
}

export function useTeamsSummary() {
  const repo = useTeamsRepo()
  return useQuery({ queryKey: teamsKeys.summary, queryFn: () => repo.summary(), staleTime: FRESH })
}

export function useAdjacent(id: string, enabled = true) {
  const repo = useTeamsRepo()
  return useQuery({ queryKey: ['teams', 'adjacent', id] as const, queryFn: () => repo.adjacent(id), staleTime: FRESH, enabled })
}

/**
 * 게시판에서 '나': 로그인한 회원 (F-AUTH-001). 로그인 전 · 확인 중 · 로그인 시간이 끝난 뒤(expired)는 null.
 * 글쓰기 · 댓글 · 수정 · 삭제는 이 값이 있어야 한다 (F-BRD-003 · F-AUTH-002).
 */
export function useTeamsMe(): Viewer | null {
  const { status, user } = useAuth()
  const userId = status === 'member' ? (user?.userId ?? null) : null
  const name = user?.name ?? ''
  return useMemo(() => (userId ? { userId, name } : null), [userId, name])
}

export function useTeamPost(id: string) {
  const repo = useTeamsRepo()
  const me = useTeamsMe()
  // 로그인 · 로그아웃으로 열쇠가 바뀌어도 같은 글이면 보던 글을 그대로 두고 다시 부른다 (다른 글로 옮겨 가면 비운다)
  return useQuery({ queryKey: teamsKeys.post(id, me?.userId), queryFn: () => repo.get(id, me), staleTime: FRESH, retry: false, placeholderData: (prev) => (prev?.id === id ? prev : undefined) })
}

export function useTeamComments(id: string, enabled = true) {
  const repo = useTeamsRepo()
  return useQuery({ queryKey: teamsKeys.comments(id), queryFn: () => repo.comments(id), staleTime: FRESH, enabled })
}

/**
 * 쓰기 뒤에는 게시판 쿼리를 모두 다시 부른다 (목록 · 숫자 · 글 · 댓글). 기다리지 않는다: 화면이 먼저 다음 주소로 옮겨 간다.
 * '나'는 누를 때의 로그인 상태 (로그인 시간이 끝났으면 null → '로그인이 필요합니다.', 쓴 내용은 화면에 그대로).
 */
function useTeamsMutation<A, R>(fn: (repo: TeamsRepository, me: Viewer | null, args: A) => Promise<R>) {
  const repo = useTeamsRepo()
  const me = useTeamsMe()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: A) => fn(repo, me, args),
    onSuccess: () => void qc.invalidateQueries({ queryKey: teamsKeys.all }),
  })
}

export const useCreatePost = () => useTeamsMutation((r, me, a: { input: PostInput }) => r.create(a.input, me))
export const useUpdatePost = () => useTeamsMutation((r, me, a: { id: string; input: PostUpdate }) => r.update(a.id, a.input, me))
export const useRemovePost = () => useTeamsMutation((r, me, a: { id: string }) => r.remove(a.id, me))
export const useAddComment = () => useTeamsMutation((r, me, a: { postId: string; content: string }) => r.addComment(a.postId, a.content, me))
