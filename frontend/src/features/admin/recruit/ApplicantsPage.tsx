import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { trackLabel } from '@/features/apply/data/rules'
import { adminKeys, errorMessage, useAdminRepos } from '../data'
import { STAGE_MAIL_LABEL } from '../data/recruit/mail'
import { SKIP_REASON_LABEL, STAGE_LABEL, stageResultLabel, type ApplicationListQuery, type ApplicationRow, type ApplicationSort, type Stage } from '../data/recruit/applications'
import { adminPath, screenById } from '../screens'
import { BulkBar, DataTable, Dialog, EmptyState, FilterTabs, PageHeader, Pagination, SearchBox, SelectField, StatusBadge, TextArea, Toolbar, TotalCount, formatDate, formatDateTime, formatDateTimeLong, useToast, type Column } from '../ui'
import { BulkResultDialog } from './BulkResultDialog'
import { MailFlowDialog } from './MailFlowDialog'
import { RegisterDialog } from './RegisterDialog'
import { Button, DialogError, FixedBadge, MailBadge, ScoreCell, StageResultBadge } from './badges'
import { keepPrevious, kstShort, useAction, useApplicationListParams, useOpened, type ApplicantLinkState, type ResultFilter } from './hooks'
import { RoundPicker } from './RoundPicker'
import { useRound, withRid } from './useRound'
import s from './recruit.module.css'

const screen = screenById('P-ARC-02')

/** 메일 발송 · 합격자 등록은 새 명세(RCT-024~027)로 옮기는 동안 막는다 (2026-12-14 결정) */

/**
 * 지원자 관리 (P-ARC-02, F-RCT-005 · 006, API-RCT-015 · 019 · 020). 위에서 모집 회차를 고른다.
 * [서류 전형] · [면접 전형] 탭(면접은 서류 합격자만) 안에서 결과(전체 · 미정 · 합격 · 불합격) · 파트 · 검색 · 정렬, 10명씩.
 * 고른 지원자의 결과를 한 번에 바꾸고, 결과를 모두 정하면 [전형 확정]으로 전형 전체를 확정한다 (메일 발송 · 합격자 등록의 선행 조건).
 * 결과 메일을 보낸 지원자는 결과가 고정되어 바꿀 수 없다. 목록 상태는 주소에 둔다 (상세에서 돌아와도 그대로).
 */
export function ApplicantsPage() {
  const repos = useAdminRepos()
  const toast = useToast()
  const compact = useMediaQuery('(max-width: 1279px)')
  const round = useRound()
  const rid = round.rid
  const params = useApplicationListParams()
  const query: ApplicationListQuery = {
    stage: params.stage,
    result: params.result === 'all' ? undefined : params.result,
    track: params.track || undefined,
    keyword: params.q || undefined,
    sort: params.sort,
    page: params.page,
  }
  const list = useQuery({ queryKey: adminKeys.section('recruit', 'applications', rid, query), queryFn: () => repos.recruit.listApplications(rid!, query), enabled: !!rid, placeholderData: keepPrevious })
  const data = list.data

  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const listKey = JSON.stringify([rid, query])
  const [selectedFor, setSelectedFor] = useState(listKey)
  if (selectedFor !== listKey) {
    // 회차 · 거르기 · 검색 · 쪽이 바뀌면 고른 것을 비운다 (다른 쪽에서 고른 것을 모르고 바꾸지 않게)
    setSelectedFor(listKey)
    setSelected(new Set())
  }
  const headingRef = useRef<HTMLHeadingElement>(null)
  const focusList = () => requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }))
  const bulk = useOpened<ApplicationRow[]>()
  const [unlock, setUnlock] = useState(false)
  const [mailOpen, setMailOpen] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const lockAction = useAction((locked: boolean, reason?: string) => repos.recruit.setStageLock(rid!, params.stage, { locked, reason }))

  const rows = data?.items
  const selectedRows = (rows ?? []).filter((r) => selected.has(r.aid))
  const summary = data?.summary
  const lock = data?.lock
  const stageName = STAGE_LABEL[params.stage]

  const confirmStage = async () => {
    try {
      await lockAction.run(true)
      toast.success(`${stageName}을 확정했습니다. 이제 결과를 바꾸려면 확정을 해제해야 합니다.`)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const linkState: ApplicantLinkState = { listSearch: params.search }
  const nameLink = (r: ApplicationRow) => (
    <Link className={s.nameLink} to={adminPath.applicant(r.aid)} state={linkState}>
      {r.name}
    </Link>
  )
  const resultCell = (r: ApplicationRow) => (
    <span className={s.stack}>
      <span className={s.inline}>
        <StageResultBadge stage={r.stage} result={r.result} />
        {r.resultFixed && <FixedBadge />}
      </span>
      {r.stage === 'INTERVIEW' &&
        (r.interviewAt ? (
          <span className={s.sub}>
            면접 <span className="num">{kstShort(r.interviewAt)}</span>
          </span>
        ) : (
          <StatusBadge tone="warning">면접 일정 미정</StatusBadge>
        ))}
    </span>
  )
  const submittedCell = (r: ApplicationRow) => (
    <span className={s.stack}>
      <span className="num">{formatDate(r.submittedAt)}</span>
      <span className={`${s.sub} num`}>{formatDateTime(r.submittedAt).slice(-5)}</span>
    </span>
  )
  const version = data?.criteriaVersion ?? 0
  const score = (r: ApplicationRow) => <ScoreCell score={r.aiScore} status={r.scoringStatus} currentVersion={version} />

  const wide: Column<ApplicationRow>[] = [
    {
      key: 'name',
      header: '이름 · 학과',
      rowHeader: true,
      cell: (r) => (
        <span className={`${s.stack} ${s.nameCell}`}>
          {nameLink(r)}
          <span className={s.sub}>{r.major}</span>
          <span className={`${s.sub} num`}>{r.maskedStudentId}</span>
        </span>
      ),
    },
    { key: 'track', header: '파트', cell: (r) => trackLabel(r.track), width: '120px', nowrap: true },
    { key: 'submittedAt', header: '지원일', cell: submittedCell, width: '104px' },
    { key: 'score', header: 'AI 점수', cell: score, nowrap: true, width: '96px' },
    { key: 'result', header: `${stageName} 결과`, cell: resultCell, width: '168px' },
    { key: 'mail', header: '결과 메일', cell: (r) => <MailBadge status={r.mailStatus} />, width: '104px' },
  ]
  const narrow: Column<ApplicationRow>[] = [
    {
      key: 'name',
      header: '지원자',
      rowHeader: true,
      cell: (r) => (
        <span className={s.stack}>
          {nameLink(r)}
          <span className={s.sub}>
            {r.major} · {trackLabel(r.track)}
          </span>
          <span className={`${s.sub} num`}>지원 {formatDateTime(r.submittedAt)}</span>
        </span>
      ),
    },
    { key: 'score', header: 'AI 점수', cell: score, nowrap: true },
    { key: 'result', header: '결과', cell: resultCell },
    { key: 'mail', header: '메일', cell: (r) => <MailBadge status={r.mailStatus} /> },
  ]

  const resultTabs: { value: ResultFilter; label: string; count?: number }[] = [
    { value: 'all', label: '전체', count: summary?.total },
    { value: 'PENDING', label: '미정', count: summary?.pending },
    { value: 'PASS', label: stageResultLabel(params.stage, 'PASS'), count: summary?.pass },
    { value: 'FAIL', label: stageResultLabel(params.stage, 'FAIL'), count: summary?.fail },
  ]
  const filtering = !!params.q || !!params.track || params.result !== 'all'

  if (round.list.data && !round.current) {
    return (
      <>
        <PageHeader title={screen.title} />
        <EmptyState
          title="모집 회차가 없습니다."
          description="지원서는 모집 회차마다 받습니다. 먼저 모집 회차를 만들어 주세요."
          action={
            <Link className="btn-primary" to={adminPath.recruitRounds}>
              모집 회차로 가기
            </Link>
          }
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={screen.title}
        description={screen.summary}
        actions={
          <>
            {params.stage === 'INTERVIEW' && (
              <Button
                variant="secondary"
                disabledReason={!lock || !summary ? '불러오는 중입니다.' : !lock.locked ? '면접 전형을 확정해야 등록할 수 있습니다.' : summary.pass === 0 ? '최종 합격자가 없습니다.' : undefined}
                onClick={() => setRegisterOpen(true)}
              >
                합격자 사용자 등록
              </Button>
            )}
            <Button
              disabledReason={!lock || !summary ? '불러오는 중입니다.' : summary.total === 0 ? '지원자가 없습니다.' : !lock.locked ? `${stageName}을 확정해야 보낼 수 있습니다.` : undefined}
              onClick={() => setMailOpen(true)}
            >
              {STAGE_MAIL_LABEL[params.stage]} 보내기
            </Button>
          </>
        }
      />
      <RoundPicker rounds={round.rounds} current={round.current} onSelect={round.select} />

      <FilterTabs<Stage>
        label="전형"
        options={[
          { value: 'DOCUMENT', label: '서류 전형' },
          { value: 'INTERVIEW', label: '면접 전형' },
        ]}
        value={params.stage}
        onChange={(v) => params.set({ stage: v, result: 'all', page: 1 })}
      />

      {lock && summary && (
        <section className={s.lockBar} aria-label={`${stageName} 확정`} data-locked={lock.locked || undefined}>
          {lock.locked ? (
            <>
              <StatusBadge tone="locked">{stageName} 확정됨</StatusBadge>
              <span>
                {lock.lockedBy} · <span className="num">{lock.lockedAt ? formatDateTimeLong(lock.lockedAt) : ''}</span>. 결과를 바꾸려면 확정을 해제해 주세요.
              </span>
              <Button variant="secondary" size="xs" onClick={() => setUnlock(true)}>
                확정 해제
              </Button>
            </>
          ) : (
            <>
              <StatusBadge tone="pending">확정 전</StatusBadge>
              <span>
                결과를 모두 정하면 {stageName}을 확정합니다. 확정해야 결과 메일을 보낼 수 있습니다. 미정 <strong className="num">{summary.pending}</strong>명
              </span>
              <Button
                variant="secondary"
                size="xs"
                busy={lockAction.pending}
                disabledReason={lockAction.pending ? undefined : summary.total === 0 ? '지원자가 없습니다.' : summary.pending > 0 ? `결과가 미정인 지원자 ${summary.pending}명을 먼저 정해 주세요.` : undefined}
                onClick={() => void confirmStage()}
              >
                {stageName} 확정
              </Button>
            </>
          )}
        </section>
      )}

      <h2 ref={headingRef} tabIndex={-1} className={s.listHeading}>
        {stageName} 지원자
      </h2>
      <Toolbar
        start={
          <>
            <FilterTabs<ResultFilter> label={`${stageName} 결과`} options={resultTabs} value={params.result} onChange={(v) => params.set({ result: v, page: 1 })} />
            <SearchBox label="지원자 검색" placeholder="이름 · 학과 · 이메일" value={params.q} onSearch={(v) => params.set({ q: v, page: 1 })} width={220} />
          </>
        }
        end={
          <>
            <SelectField
              label="파트"
              hideLabel
              className={s.sortField}
              options={[{ value: '', label: '모든 파트' }, ...(round.current?.tracks ?? []).map((t) => ({ value: t, label: trackLabel(t) }))]}
              value={params.track}
              onChange={(e) => params.set({ track: e.target.value, page: 1 })}
            />
            <SelectField
              label="정렬"
              hideLabel
              className={s.sortField}
              options={[
                { value: 'submittedAt', label: '지원일 최신순' },
                { value: 'aiScore', label: 'AI 점수 높은 순' },
                { value: 'name', label: '이름순' },
              ]}
              value={params.sort}
              onChange={(e) => params.set({ sort: e.target.value as ApplicationSort, page: 1 })}
            />
          </>
        }
      />
      <div className={s.countRow}>
        <TotalCount total={data?.total ?? 0} unit="명" searching={filtering} />
        {params.sort === 'aiScore' && <p className={s.muted}>AI 점수 높은 순 · 채점 전 · 산정 실패는 맨 뒤</p>}
        <BulkBar count={selected.size} unit="명" onClear={() => setSelected(new Set())}>
          <Button variant="secondary" size="xs" disabledReason={lock?.locked ? `${stageName}이 확정되어 결과를 바꿀 수 없습니다.` : undefined} onClick={() => bulk.open(selectedRows)}>
            결과 일괄 변경
          </Button>
        </BulkBar>
      </div>

      <DataTable
        caption={`${stageName} 지원자 목록`}
        rows={rid ? rows : undefined}
        rowKey={(r) => r.aid}
        loading={(list.isFetching && list.isPlaceholderData) || round.list.isPending}
        error={
          list.isError && !data ? (
            <span className={s.inline}>
              {errorMessage(list.error)}
              <Button variant="secondary" size="xs" onClick={() => void list.refetch()}>
                다시 불러오기
              </Button>
            </span>
          ) : undefined
        }
        empty={
          filtering ? (
            '조건에 맞는 지원자가 없습니다.'
          ) : params.stage === 'INTERVIEW' ? (
            '서류 합격자가 없습니다. 서류 전형에서 결과를 정해 주세요.'
          ) : (
            <EmptyState
              title="아직 접수된 지원서가 없습니다."
              description="지원폼을 게시하고 회차를 게시 예약하면, 지원 기간 동안 받은 지원서가 여기에 쌓입니다."
              action={
                <Link className="link-go" to={withRid(adminPath.recruitForm, rid)}>
                  지원서 질문 보기
                </Link>
              }
            />
          )
        }
        selection={{ selected, onChange: setSelected, label: (r) => `${r.name} 선택` }}
        columns={compact ? narrow : wide}
        minWidth={compact ? 620 : 900}
      />
      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          onChange={(p) => {
            params.set({ page: p })
            focusList()
          }}
          label="지원자 목록 페이지"
        />
      )}

      {bulk.state && rid && (
        <BulkResultDialog
          key={`bulk-${bulk.state.key}`}
          open={bulk.state.open}
          rid={rid}
          stage={params.stage}
          rows={bulk.state.value}
          onClose={bulk.close}
          onDone={(r, result) => {
            bulk.close()
            setSelected(new Set())
            focusList()
            const names = new Map((rows ?? []).map((x) => [x.aid, x.name]))
            const skipped = r.skipped.length ? ` 바꾸지 않은 ${r.skipped.length}명: ${r.skipped.map((x) => `${names.get(x.aid) ?? x.aid}(${SKIP_REASON_LABEL[x.reason]})`).join(', ')}.` : ''
            if (r.updated.length === 0) toast.error(`결과를 바꾼 지원자가 없습니다.${skipped}`)
            else toast.success(`지원자 ${r.updated.length}명의 결과를 ${stageResultLabel(params.stage, result)}(으)로 바꿨습니다.${skipped}`)
          }}
        />
      )}
      {registerOpen && rid && round.current && <RegisterDialog rid={rid} cohort={round.current.cohort} onClose={() => setRegisterOpen(false)} />}
      {mailOpen && rid && <MailFlowDialog rid={rid} stage={params.stage} targets="ALL" onClose={() => setMailOpen(false)} />}
      {unlock && (
        <UnlockDialog
          stageName={stageName}
          onClose={() => setUnlock(false)}
          onSubmit={async (reason) => {
            await lockAction.run(false, reason)
            setUnlock(false)
            toast.success(`${stageName} 확정을 해제했습니다. 결과 메일을 보낸 지원자는 계속 바꿀 수 없습니다.`)
          }}
        />
      )}
    </>
  )
}

/** 전형 확정 해제: 사유 필수 (API-RCT-020, 이력에 남는다) */
function UnlockDialog({ stageName, onClose, onSubmit }: { stageName: string; onClose: () => void; onSubmit: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    if (!reason.trim()) return setFieldError('확정을 해제하는 사유를 입력해 주세요.')
    setBusy(true)
    try {
      await onSubmit(reason.trim())
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`${stageName} 확정을 해제할까요?`}
      description="해제하면 결과를 다시 바꿀 수 있습니다. 결과 메일 발송에 성공한 지원자는 계속 바꿀 수 없습니다. 사유와 해제한 운영진이 이력에 남습니다."
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            닫기
          </Button>
          <Button type="submit" busy={busy}>
            확정 해제
          </Button>
        </>
      }
    >
      <DialogError message={error} />
      <TextArea
        label="해제 사유"
        required
        rows={3}
        value={reason}
        error={fieldError}
        onChange={(e) => {
          setReason(e.target.value)
          setFieldError(undefined)
        }}
      />
    </Dialog>
  )
}
