import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { adminKeys, useAdminRepos } from '../data'
import { RECRUITMENT_STATUS_LABEL, type Recruitment } from '../data/recruit/rounds'

/**
 * 지금 보는 모집 회차 (주소 ?rid=, 없으면 최신 기수, 2026-12-14 결정: 상단에서 회차 고르기).
 * 지원폼 · 평가 기준 화면이 같이 쓴다. 탭을 옮겨도 같은 회차를 보게 링크에 ?rid= 를 붙인다 (withRid).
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

/** 같은 회차를 보게 ?rid= 를 붙인 주소 */
export const withRid = (path: string, rid: string | null | undefined) => (rid ? `${path}?rid=${encodeURIComponent(rid)}` : path)

/** 회차 한 줄 이름: '4기 일반 멤버 모집 · 마감' */
export const roundLabel = (r: Pick<Recruitment, 'title' | 'status'>) => `${r.title} · ${RECRUITMENT_STATUS_LABEL[r.status]}`

