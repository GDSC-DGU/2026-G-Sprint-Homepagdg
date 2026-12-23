import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { trackLabel } from '@/features/apply/data/rules'
import { adminKeys, errorMessage, useAdminRepos } from '../data'
import { kstDateTime } from '../data/recruit/rules'
import { APPLY_STATE_LABEL, RECRUITMENT_STATUS_LABEL, type Recruitment, type RecruitmentStatus } from '../data/recruit/rounds'
import { adminPath, screenById } from '../screens'
import { DataTable, EmptyState, PageHeader, StatusBadge, useConfirm, useToast, type BadgeTone, type Column } from '../ui'
import { Button } from './badges'
import { useAction } from './hooks'
import { RoundDialog } from './RoundDialog'
import { withRid } from './useRound'
import s from './recruit.module.css'

const STATUS_TONE: Record<RecruitmentStatus, BadgeTone> = { DRAFT: 'muted', SCHEDULED: 'pending', OPEN: 'success', CLOSED: 'neutral' }

/**
 * 모집 회차 (새 화면, API-RCT-006~008, 2026-12-14 결정: 모집 관리에 '모집 회차' 메뉴).
 * 회차 목록(최신 기수 순) · [회차 만들기] · 줄 [수정] · 상태 바꾸기:
 * 준비 중 → [게시 예약](지원폼 게시 뒤) → 기간이 되면 모집 중 → 기간이 끝나면 마감. 모집 중에도 [마감]으로 직접 닫고 [다시 열기]로 재개한다.
 * 지원 가능 여부는 저장된 상태가 아니라 기간 · 직접 마감으로 매번 계산한다 (공개 지원서와 같은 규칙).
 */
export function RecruitRoundsPage() {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const screen = screenById('P-ARC-11')
  const list = useQuery({ queryKey: adminKeys.section('recruit', 'rounds'), queryFn: () => repos.recruit.listRecruitments() })
  const rounds = list.data?.items ?? []
  const [dialog, setDialog] = useState<{ round: Recruitment | null } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const change = useAction((rid: string, status: 'SCHEDULED' | 'OPEN' | 'CLOSED') => repos.recruit.updateRecruitment(rid, { status }))

  const setStatus = async (r: Recruitment, status: 'SCHEDULED' | 'OPEN' | 'CLOSED') => {
    const text = {
      SCHEDULED: { title: `${r.title}을(를) 게시 예약할까요?`, body: `지원 시작(${kstDateTime(r.applyStartAt)})이 되면 모집이 열리고, 홈페이지 Recruits에서 지원할 수 있습니다.`, confirmLabel: '게시 예약' },
      CLOSED: { title: `${r.title}을(를) 지금 마감할까요?`, body: '바로 지원을 받지 않습니다. 작성 중이던 지원자도 제출할 수 없습니다. 마감 일시 전이면 [다시 열기]로 재개할 수 있습니다.', confirmLabel: '마감', tone: 'danger' as const },
      OPEN: { title: `${r.title}을(를) 다시 열까요?`, body: `마감 일시(${kstDateTime(r.applyEndAt)})까지 다시 지원을 받습니다.`, confirmLabel: '다시 열기' },
    }[status]
    if (!(await confirm(text))) return
    setBusy(r.rid)
    try {
      const next = await change.run(r.rid, status)
      toast.success(`${next.title}: ${RECRUITMENT_STATUS_LABEL[next.status]}으로 바꿨습니다.`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const columns: Column<Recruitment>[] = [
    { key: 'cohort', header: '기수', width: '64px', nowrap: true, cell: (r) => <span className="num">{r.cohort}기</span> },
    {
      key: 'title',
      header: '회차',
      rowHeader: true,
      cell: (r) => (
        <span className={s.stack}>
          <span className={s.roundTitle}>{r.title}</span>
          <span className={s.sub}>
            {r.tracks.length > 0 && `${r.tracks.map(trackLabel).join(' · ')} · `}
            <span className="num">{r.rid}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'period',
      header: '지원 기간 (KST)',
      width: '200px',
      cell: (r) => (
        <span className={`${s.stack} num`}>
          <span>{kstDateTime(r.applyStartAt)}</span>
          <span className={s.sub}>~ {kstDateTime(r.applyEndAt)}</span>
        </span>
      ),
    },
    {
      key: 'status',
      header: '상태',
      width: '132px',
      cell: (r) => (
        <span className={s.stack}>
          <StatusBadge tone={STATUS_TONE[r.status]}>{RECRUITMENT_STATUS_LABEL[r.status]}</StatusBadge>
          <span className={s.sub}>{APPLY_STATE_LABEL[r.applyState]}</span>
        </span>
      ),
    },
    { key: 'count', header: '지원서', width: '72px', align: 'end', cell: (r) => <span className="num">{r.applicationCount}</span> },
    {
      key: 'actions',
      header: '관리',
      hideHeader: true,
      width: '260px',
      align: 'end',
      cell: (r) => (
        <span className={s.roundActions}>
          <Link className="link-go" to={withRid(adminPath.recruitForm, r.rid)} aria-label={`${r.title} 지원폼`}>
            지원폼
          </Link>
          <Button variant="secondary" size="xs" aria-haspopup="dialog" aria-label={`${r.title} 수정`} onClick={() => setDialog({ round: r })}>
            수정
          </Button>
          {r.status === 'DRAFT' && (
            <Button size="xs" busy={busy === r.rid} aria-label={`${r.title} 게시 예약`} onClick={() => void setStatus(r, 'SCHEDULED')}>
              게시 예약
            </Button>
          )}
          {(r.status === 'SCHEDULED' || r.status === 'OPEN') && (
            <Button variant="secondary" size="xs" busy={busy === r.rid} aria-label={`${r.title} 마감`} onClick={() => void setStatus(r, 'CLOSED')}>
              마감
            </Button>
          )}
          {r.applyState === 'CLOSED_MANUALLY' && (
            <Button variant="secondary" size="xs" busy={busy === r.rid} aria-label={`${r.title} 다시 열기`} onClick={() => void setStatus(r, 'OPEN')}>
              다시 열기
            </Button>
          )}
        </span>
      ),
    },
  ]

  const nextCohort = Math.max(0, ...rounds.map((r) => r.cohort)) + 1

  return (
    <>
      <PageHeader
        title={screen.title}
        description={screen.summary}
        actions={
          <Button aria-haspopup="dialog" onClick={() => setDialog({ round: null })} disabled={!list.data}>
            회차 만들기
          </Button>
        }
      />
      <p className={s.roundFlow}>준비 중 → (지원폼 게시) → 게시 예약 → 지원 시작 시각에 모집 중 → 마감 시각에 마감. 모집 중에도 직접 마감 · 다시 열기를 할 수 있습니다.</p>
      <DataTable
        caption="모집 회차"
        columns={columns}
        rows={list.data?.items}
        rowKey={(r) => r.rid}
        loading={list.isFetching}
        error={
          list.isError && (
            <>
              {errorMessage(list.error)}
              <Button variant="secondary" size="xs" onClick={() => void list.refetch()}>
                다시 불러오기
              </Button>
            </>
          )
        }
        empty={<EmptyState title="모집 회차가 없습니다." description="[회차 만들기]로 기수 · 지원 기간 · 지원 파트를 정해 주세요." />}
        minWidth={900}
      />
      {dialog && (
        <RoundDialog
          round={dialog.round}
          nextCohort={nextCohort}
          onClose={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null)
            toast.success(message)
          }}
        />
      )}
    </>
  )
}
