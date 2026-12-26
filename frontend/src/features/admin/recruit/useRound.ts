import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { useNow } from '../dashboard/useNow'
import { adminKeys } from '../data/queryKeys'
import { loadProgress } from '../data/recruit/progress'
import { ROUND_STATE_LABEL, roundState, type Recruitment } from '../data/recruit/rounds'
import { useAdminRepos } from '../data/useAdminData'

/**
 * 지금 보는 모집 회차 (주소 ?rid=, 없으면 최신 기수, 2026-12-14 결정: 상단에서 회차 고르기).
 * 모집 화면끼리 옮겨도 같은 회차를 보게 링크에 ?rid= 를 붙인다 (withRid).
 */
export function useRound() {
  const repos = useAdminRepos()
  const [params, setParams] = useSearchParams()
  const list = useQuery({ queryKey: adminKeys.section('recruit', 'rounds'), queryFn: () => repos.recruit.listRecruitments() })
  const rounds = list.data?.items ?? []
  const wanted = params.get('rid')
  const current: Recruitment | null = rounds.find((r) => r.rid === wanted) ?? rounds[0] ?? null
  const select = (rid: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('rid', rid)
        return next
      },
      { replace: true },
    )
  return { list, rounds, current, rid: current?.rid ?? null, select }
}

/** 회차의 질문 · 평가 기준 · 심사 상황 (진행 줄과 편집 화면이 같이 쓴다) */
export function useRoundProgress(round: Recruitment | null) {
  const repos = useAdminRepos()
  return useQuery({
    queryKey: adminKeys.section('recruit', 'progress', round?.rid, round?.applyState, round?.applicationCount),
    queryFn: () => loadProgress(repos.recruit, round!),
    enabled: !!round,
    // 지원자 수나 상태만 바뀌었으면 새로 받는 동안 보던 것을 둔다 (화면이 비었다 다시 그려지지 않게)
    placeholderData: (previous, query) => (query?.queryKey.includes(round?.rid) ? previous : undefined),
  })
}

/** 같은 회차를 보게 ?rid= 를 붙인 주소 */
export const withRid = (path: string, rid: string | null | undefined) => (rid ? `${path}?rid=${encodeURIComponent(rid)}` : path)

/** 회차 고르기의 한 줄: '4기 일반 멤버 모집, 마감' */
export function useRoundLabel() {
  const now = useNow()
  return (r: Recruitment) => `${r.title}, ${ROUND_STATE_LABEL[roundState(r, now)]}`
}
