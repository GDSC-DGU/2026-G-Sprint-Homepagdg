import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { trackLabel } from '@/features/apply/data/rules'
import { useAction } from '../boards/useAction'
import { useNow } from '../dashboard/useNow'
import { errorMessage } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { koreanTime, loadProgress, type RoundProgress, type StepId } from '../data/recruit/progress'
import { CRITERIA_WEIGHT_TOTAL, ROUND_STATE_LABEL, roundState, type Recruitment, type RoundState } from '../data/recruit/rounds'
import { useAdminRepos } from '../data/useAdminData'
import { screenById } from '../screens'
import { Button, ButtonLink, EmptyState, PageHeader, StatusBadge, formatPeriod, formatTimeSpan, objectParticle, useConfirm, useToast, type ConfirmText } from '../ui'
import { RoundInfoPanel, RoundPanel } from './RoundPanel'
import { StepList } from './RoundSteps'
import { roundNow, type RoundAct } from './roundNow'
import { useRound } from './useRound'
import s from './setup.module.css'

const screen = screenById('P-ARC-11')

type NextStatus = 'SCHEDULED' | 'OPEN' | 'CLOSED'
/** 열린 판: 만들기 · 수정(마감했으면 보기) */
type Panel = { round: Recruitment | null } | null

const StateBadge = ({ state }: { state: RoundState }) => <StatusBadge tone={state === 'OPEN' ? 'success' : 'muted'}>{ROUND_STATE_LABEL[state]}</StatusBadge>
const titleWith = (r: Recruitment) => `${r.title}${objectParticle(r.title)}`

/** 상태를 바꾸기 전에 묻는 말 (예약 · 예약 취소 · 마감 · 다시 열기) */
function statusConfirm(r: Recruitment, p: RoundProgress, state: RoundState, next: NextStatus, now: number): ConfirmText {
  const start = koreanTime(r.applyStartAt)
  const end = koreanTime(r.applyEndAt)
  if (next === 'SCHEDULED') {
    const edited = p.form.status !== 'PUBLISHED'
    const late = now >= Date.parse(r.applyStartAt)
    return {
      title: `${titleWith(r)} 예약할까요?`,
      body: [
        edited && '수정한 질문을 아직 게시하지 않았습니다. 지금 예약하면 전에 게시한 질문으로 모집합니다.',
        late && '시작 시각이 지나 예약하면 바로 모집을 시작합니다.',
        !edited && !late && '모집을 시작하기 전까지 기간과 파트를 수정할 수 있습니다.',
      ]
        .filter(Boolean)
        .join(' '),
      facts: [
        ['지원서 질문', edited ? '전에 게시한 질문' : `질문 ${p.form.questions.length}개`],
        ['평가 기준', `항목 ${p.criteria.items.length}개, ${CRITERIA_WEIGHT_TOTAL}점`],
        ['자동으로 시작', late ? '예약하면 바로' : start],
        ['자동으로 마감', end],
      ],
      confirmLabel: '이 기간으로 예약하기',
    }
  }
  if (next === 'CLOSED')
    return state === 'RESERVED'
      ? { title: '모집 예약을 취소할까요?', body: `${start}에 모집을 시작하지 않습니다. 시작하기 전까지 다시 예약할 수 있습니다.`, confirmLabel: '예약 취소하기', tone: 'danger' }
      : { title: `${titleWith(r)} 지금 마감할까요?`, body: `바로 접수가 중단되며, 작성 중인 지원자도 제출할 수 없습니다. ${end} 전까지는 다시 열 수 있습니다.`, confirmLabel: '지금 마감하기', tone: 'danger' }
  return state === 'CANCELED'
    ? { title: `${titleWith(r)} 다시 예약할까요?`, body: `${start}에 모집이 자동으로 시작됩니다.`, confirmLabel: '다시 예약하기' }
    : { title: `${titleWith(r)} 다시 열까요?`, body: `${end}까지 다시 지원을 받습니다.`, confirmLabel: '모집 다시 열기' }
}
function statusDone(r: Recruitment, state: RoundState, next: NextStatus): string {
  if (next === 'SCHEDULED') return `${titleWith(r)} 예약했습니다.`
  if (next === 'CLOSED') return state === 'RESERVED' ? `${r.title} 예약을 취소했습니다.` : `${titleWith(r)} 마감했습니다.`
  return `${titleWith(r)} ${state === 'CANCELED' ? '다시 예약했습니다.' : '다시 열었습니다.'}`
}

/**
 * 모집 회차 (P-ARC-11, API-RCT-006~008). 회차 하나를 골라 '지금 할 일' 하나와 진행 순서 여덟 단계를 보여 준다 (?rid=, 없으면 최신 기수).
 * 이 화면에서 하는 일: 회차 만들기 · 수정, 모집 예약 · 예약 취소 · 지금 마감 · 다시 열기. 나머지 단계는 그 화면으로 보낸다.
 * 어디까지 왔는지는 data/recruit/progress.ts, 할 일 문장은 대시보드와 같다 (roundNow.ts).
 */
export function RecruitRoundsPage() {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const now = useNow()
  const { list, rounds, current, select } = useRound()
  // 다른 회차의 '다음 할 일'까지 한 번에
  const progress = useQuery({
    queryKey: adminKeys.section('recruit', 'progress-all', rounds.map((r) => `${r.rid}:${r.applyState}:${r.applicationCount}`)),
    queryFn: async () => new Map(await Promise.all(rounds.map(async (r) => [r.rid, await loadProgress(repos.recruit, r)] as const))),
    enabled: rounds.length > 0,
    placeholderData: (previous) => previous,
    // Map 은 구조 비교를 하지 않는다
    structuralSharing: false,
  })
  const [panel, setPanel] = useState<Panel>(null)
  /** 저장한 뒤 새 목록을 받을 때까지 기다린다 (버튼은 그동안 처리 중) */
  const refresh = () => list.refetch({ cancelRefetch: false })
  const change = useAction(async (rid: string, status: NextStatus) => {
    await repos.recruit.updateRecruitment(rid, { status })
    await refresh()
  })
  const titleRef = useRef<HTMLHeadingElement>(null)

  const p = current && progress.data?.get(current.rid)
  const error = list.error ?? progress.error

  const setStatus = async (r: Recruitment, mine: RoundProgress, next: NextStatus) => {
    const state = roundState(r, now)
    if (!(await confirm(statusConfirm(r, mine, state, next, now)))) return
    try {
      await change.run(r.rid, next)
      toast.success(statusDone(r, state, next))
      // 누른 버튼은 다른 할 일로 바뀐다
      titleRef.current?.focus({ preventScroll: true })
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  const act = (r: Recruitment, mine: RoundProgress, what: RoundAct) => (what === 'edit' ? setPanel({ round: r }) : void setStatus(r, mine, what === 'reserve' ? 'SCHEDULED' : 'OPEN'))
  const show = (rid: string) => {
    select(rid)
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 })
      titleRef.current?.focus({ preventScroll: true })
    })
  }

  const detail = (r: Recruitment, mine: RoundProgress) => {
    const state = roundState(r, now)
    const todo = roundNow(r, mine, now)
    const button = (label: string, next: NextStatus) => (
      <Button variant="secondary" size="xs" busy={change.pending} onClick={() => void setStatus(r, mine, next)}>
        {label}
      </Button>
    )
    // '지금 할 일'에 같은 버튼이 있으면 단계에는 넣지 않는다
    const actions: Partial<Record<StepId, ReactNode>> = {
      reserve:
        state === 'RESERVED' ? button('예약 취소하기', 'CLOSED') : state === 'DRAFT' && mine.form.publishedVersion !== null && todo.action?.act !== 'reserve' && now <= Date.parse(r.applyEndAt) ? button('모집 예약하기', 'SCHEDULED') : undefined,
      receive: state === 'OPEN' ? button('지금 마감하기', 'CLOSED') : state === 'CLOSED' && r.closedManually && now <= Date.parse(r.applyEndAt) ? button('모집 다시 열기', 'OPEN') : undefined,
    }
    return (
      <section aria-labelledby="round-title">
        <div className={s.roundHead}>
          <h2 id="round-title" ref={titleRef} tabIndex={-1} className={s.roundTitle}>
            {r.title}
          </h2>
          <StateBadge state={state} />
        </div>
        <div className={s.roundInfo}>
          <span>모집 기간 {formatTimeSpan(r.applyStartAt, r.applyEndAt)}</span>
          {r.tracks.length > 0 && <span>지원 파트 {r.tracks.map(trackLabel).join(', ')}</span>}
          <button type="button" className={s.textButton} aria-haspopup="dialog" onClick={() => setPanel({ round: r })}>
            {state === 'CLOSED' ? '회차 정보 보기' : '회차 정보 수정'}
          </button>
        </div>
        <div className={s.now} role="region" aria-label="지금 할 일">
          <div>
            <p className={s.nowTitle}>{todo.title}</p>
            <p>{todo.detail}</p>
          </div>
          {todo.action?.to && <ButtonLink to={todo.action.to}>{todo.action.label}</ButtonLink>}
          {todo.action?.act && (
            <Button busy={change.pending} onClick={() => act(r, mine, todo.action!.act!)}>
              {todo.action.label}
            </Button>
          )}
        </div>
        <StepList round={r} progress={mine} now={now} actions={actions} />
      </section>
    )
  }

  const others = rounds.filter((r) => r.rid !== current?.rid)
  return (
    <>
      <PageHeader
        title={screen.title}
        description={screen.summary}
        actions={
          <Button variant={list.data && rounds.length === 0 ? 'primary' : 'secondary'} aria-haspopup="dialog" disabled={!list.data} onClick={() => setPanel({ round: null })}>
            회차 만들기
          </Button>
        }
      />
      {current && p ? (
        detail(current, p)
      ) : error ? (
        <EmptyState title="모집 회차를 불러오지 못했습니다" description={errorMessage(error)} action={<Button onClick={() => void (list.isError ? list.refetch() : progress.refetch())}>다시 불러오기</Button>} />
      ) : list.data && rounds.length === 0 ? (
        <EmptyState title="아직 모집 회차가 없습니다" description="회차를 만들면 질문 작성부터 회원 등록까지 순서대로 안내합니다." />
      ) : (
        <p className={s.loading} role="status">
          불러오는 중입니다
        </p>
      )}
      {current && p && others.length > 0 && (
        <section className={s.others} aria-labelledby="other-rounds">
          <h2 id="other-rounds">다른 회차</h2>
          <ul>
            {others.map((r) => {
              const mine = progress.data?.get(r.rid)
              return (
                <li key={r.rid}>
                  <span className={s.otherTitle}>
                    <b>{r.title}</b>
                    <StateBadge state={roundState(r, now)} />
                  </span>
                  <span className={s.soft}>{formatPeriod(r.applyStartAt, r.applyEndAt)}</span>
                  <span className={s.soft} data-none={!r.applicationCount || undefined}>
                    {r.applicationCount ? `지원 ${r.applicationCount.toLocaleString()}명` : '-'}
                  </span>
                  <span>{mine && roundNow(r, mine, now).title}</span>
                  <Button variant="secondary" size="xs" aria-label={`${r.title} 진행 상황 보기`} onClick={() => show(r.rid)}>
                    진행 상황 보기
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {panel &&
        (panel.round && roundState(panel.round, now) === 'CLOSED' ? (
          <RoundInfoPanel round={panel.round} onClose={() => setPanel(null)} />
        ) : (
          <RoundPanel
            round={panel.round}
            rounds={rounds}
            now={now}
            refresh={refresh}
            onClose={() => setPanel(null)}
            onSaved={(message, rid) => {
              setPanel(null)
              toast.success(message)
              select(rid)
            }}
          />
        ))}
    </>
  )
}
