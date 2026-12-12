import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { APPLY_FORM_LIVE } from '@/config/site'
import { recruitStatus, serverRecruitStatus, type RecruitStatus } from '@/content/recruitingStatus'
import { createHttpApplyRepository } from '@/features/apply/data/httpRepository'
import { applyKeys } from '@/features/apply/data/keys'

const api = createHttpApplyRepository(import.meta.env.VITE_API_BASE ?? '/api')

/**
 * 지금 모집 상태 (머리말 · 홈 · 지원 안내 · 페이지 끝 띠가 같이 쓴다). today 는 useToday() 의 한국 날짜.
 *  - 사이트 안 지원서가 꺼져 있으면(기본) recruiting.json 날짜로 정한다 (recruitStatus)
 *  - 켜져 있으면(VITE_APPLY_FORM=live) 서버의 현재 모집(API-RCT-001)을 따른다 (serverRecruitStatus).
 *    지원서 페이지와 같은 키라 한 번 받은 응답을 같이 쓴다 (1분 동안 다시 부르지 않음).
 *    받기 전에는 checking: true (상태 문장 · 지원 버튼을 아직 내지 않는다), 받지 못하면 일정 미정으로 둔다
 * live 는 테스트에서만 바꾼다.
 */
export function useRecruitStatus(today: string, live: boolean = APPLY_FORM_LIVE): RecruitStatus {
  const cur = useQuery({ queryKey: applyKeys.current, queryFn: () => api.getCurrent(), enabled: live, staleTime: 60_000, retry: false })
  return useMemo(() => {
    if (!live) return recruitStatus(today)
    if (cur.isPending) return { ...serverRecruitStatus(null, today), checking: true }
    return serverRecruitStatus(cur.data ?? null, today)
  }, [live, today, cur.isPending, cur.data])
}
