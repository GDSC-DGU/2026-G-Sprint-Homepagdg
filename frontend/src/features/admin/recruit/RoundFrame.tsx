import type { ReactNode } from 'react'
import { useNow } from '../dashboard/useNow'
import { errorMessage } from '../data/common/errors'
import type { RoundProgress } from '../data/recruit/progress'
import type { Recruitment } from '../data/recruit/rounds'
import { adminPath, type screenById } from '../screens'
import { Button, ButtonLink, EmptyState, PageHeader } from '../ui'
import { useRound, useRoundProgress } from './useRound'
import s from './setup.module.css'

export interface RoundView {
  round: Recruitment
  rounds: readonly Recruitment[]
  select: (rid: string) => void
  progress: RoundProgress
  now: number
  /** 저장한 뒤 새 값을 받을 때까지 기다린다 (버튼은 그동안 처리 중) */
  refresh: () => Promise<unknown>
}

/**
 * 회차마다 따로 있는 화면(지원서 질문 · 평가 기준 · 지원자)의 앞부분: 회차와 진행 상황을 받을 때까지, 또는 회차가 없거나 실패했을 때 안내를 보인다.
 * 다 받으면 화면(children)에 넘긴다.
 */
export function RoundFrame({
  screen,
  empty,
  children,
}: {
  screen: ReturnType<typeof screenById>
  /** 회차가 하나도 없을 때의 안내 */
  empty: string
  children: (view: RoundView) => ReactNode
}) {
  const { list, rounds, current, select } = useRound()
  const progress = useRoundProgress(current)
  const now = useNow()

  if (current && progress.data) return children({ round: current, rounds, select, progress: progress.data, now, refresh: () => progress.refetch({ cancelRefetch: false }) })

  const error = list.error ?? progress.error
  return (
    <>
      <PageHeader title={screen.title} description={screen.summary} />
      {error ? (
        <EmptyState title={`${screen.title} 화면을 불러오지 못했습니다`} description={errorMessage(error)} action={<Button onClick={() => void (list.isError ? list.refetch() : progress.refetch())}>다시 불러오기</Button>} />
      ) : list.data && !current ? (
        <EmptyState title="모집 회차가 없습니다" description={empty} action={<ButtonLink to={adminPath.recruitRounds}>모집 회차 만들러 가기</ButtonLink>} />
      ) : (
        <p className={s.loading} role="status">
          불러오는 중입니다
        </p>
      )}
    </>
  )
}
