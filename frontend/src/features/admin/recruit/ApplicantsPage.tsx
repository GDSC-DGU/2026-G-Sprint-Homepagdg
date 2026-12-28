import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { trackLabel } from '@/features/apply/data/rules'
import { keepPrevious, pageSizeOf, useClampPage, useCompactTable, useSelection } from '../boards/listHooks'
import { BOARD_PAGE_SIZE } from '../boards/pageSize'
import { useAction } from '../boards/useAction'
import { useListParams } from '../boards/useListParams'
import { errorMessage } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { RESULT_BATCH_MAX, RESULT_LABEL, STAGE_LABEL, UNLOCK_REASON_MAX, type ApplicationRow, type Stage, type StageResult } from '../data/recruit/applications'
import type { StageSnapshot } from '../data/recruit/progress'
import { membersRegistered, reviewFlow, withoutMail, withoutSchedule, type FlowAct } from '../data/recruit/review'
import { roundState } from '../data/recruit/rounds'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath, screenById } from '../screens'
import {
  BulkBar,
  Button,
  DataTable,
  EmptyState,
  FilterTabs,
  InlineSelect,
  PageHeader,
  PhoneRow,
  RowTitle,
  SearchBox,
  StatusBadge,
  TablePager,
  Tabs,
  Toolbar,
  directionParticle,
  formatClock,
  formatNumber,
  formatPeriod,
  formatShortDay,
  formatWhen,
  useConfirm,
  useToast,
  type Column,
  type RowLink,
} from '../ui'
import { IconLock } from '../ui/icons'
import { InterviewPanel } from './InterviewPanel'
import { MailFlowDialog } from './MailFlowDialog'
import { ReasonDialog } from './ReasonDialog'
import { RegisterDialog } from './RegisterDialog'
import { ReviewStrip } from './ReviewStrip'
import { RoundFrame, type RoundView } from './RoundFrame'
import { RoundPicker } from './RoundPicker'
import { StepLine } from './RoundSteps'
import { RESULT_PARAM, SORTS, allApplicants, applicantPage, dayKey, readList, sortParam, type ApplicantLink, type ListSort, type ResultFilter } from './applicantList'
import { RESULT_TONE } from './display'
import frame from './setup.module.css'
import s from './applicants.module.css'

const screen = screenById('P-ARC-02')
const rowKey = (r: ApplicationRow) => r.aid
const stageParam = (stage: Stage) => (stage === 'INTERVIEW' ? 'interview' : null)
/** 전형을 옮기면 거르기는 처음으로 */
const CLEAR = { result: null, track: null, q: null, sort: null, page: null }

/** 열린 팝업 하나 */
type Open = { kind: 'mail' | 'register' | 'unlock' } | { kind: 'schedule'; aid: string } | null

/**
 * 지원자 (P-ARC-02, F-RCT-005~008 · 010, API-RCT-015 · 019~027). 위에서 모집 회차를 고른다.
 * 서류 · 면접 탭마다 할 일 순서와 다음 버튼 하나(data/recruit/review.ts), 그 아래 목록. 이름을 누르면 지원서 상세로 간다.
 * 한 번에 여럿을 골라 결과를 바꾸고, 모두 정하면 확정한다. 확정해야 결과 메일을 보내고 합격자를 회원으로 등록할 수 있다.
 * 결과 메일을 받은 지원자의 결과는 바꿀 수 없다. 목록 상태는 주소에 둔다 (상세에서 돌아와도 그대로, applicantList.ts).
 */
export function ApplicantsPage() {
  return (
    <RoundFrame screen={screen} empty="모집 회차를 만들고 모집을 시작하면 지원서가 여기에 표시됩니다.">
      {(view) => <Applicants key={view.round.rid} {...view} />}
    </RoundFrame>
  )
}

function Applicants(view: RoundView) {
  const { round, rounds, progress, now } = view
  const lp = useListParams()
  const select = (rid: string) => lp.set({ rid, stage: null, ...CLEAR })
  const { document: doc, interview } = progress
  const stage = readList(lp.get).stage

  const other = rounds.find((r) => r.rid !== round.rid && r.applicationCount > 0)
  const body =
    round.applicationCount === 0 ? (
      <EmptyState
        title="아직 접수된 지원서가 없습니다"
        description={roundState(round, now) === 'CLOSED' ? '모집을 마감한 회차입니다.' : '모집을 시작하면 지원서가 여기에 표시됩니다.'}
        action={
          other && (
            <Button variant="secondary" onClick={() => select(other.rid)}>
              {other.cohort}기 지원자 보기
            </Button>
          )
        }
      />
    ) : !doc || !interview ? (
      <EmptyState title="지원자 기능을 준비하고 있습니다" description={`서버가 준비되면 지원자 ${formatNumber(round.applicationCount)}명이 여기에 표시됩니다.`} />
    ) : (
      <Tabs<Stage>
        label="전형"
        value={stage}
        onChange={(v) => lp.set({ ...CLEAR, stage: stageParam(v) })}
        items={(['DOCUMENT', 'INTERVIEW'] as const).map((v) => ({
          value: v,
          label: STAGE_LABEL[v],
          count: (v === 'DOCUMENT' ? doc : interview).summary.total,
          panel: <StageView key={v} {...view} stage={v} doc={doc} interview={interview} />,
        }))}
      />
    )

  return (
    <>
      <PageHeader title={screen.title} description={screen.summary} />
      <div className={frame.roundBar}>
        <RoundPicker rounds={rounds} current={round} onSelect={select} />
        <span className={frame.soft}>
          모집 기간 {formatPeriod(round.applyStartAt, round.applyEndAt)}
          {round.applicationCount > 0 && `, 지원서 ${formatNumber(round.applicationCount)}건`}
        </span>
      </div>
      <StepLine round={round} progress={progress} now={now} />
      {body}
    </>
  )
}

function StageView({ round, now, refresh, stage, doc, interview }: RoundView & { stage: Stage; doc: StageSnapshot; interview: StageSnapshot }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const lp = useListParams()
  const isDoc = stage === 'DOCUMENT'
  const name = STAGE_LABEL[stage]
  const snap = isDoc ? doc : interview
  const { summary } = snap
  const rid = round.rid

  // ── 목록 ──
  const state = readList(lp.get)
  const page = lp.num('page')
  const pageSize = pageSizeOf(lp.num('size'), BOARD_PAGE_SIZE)
  const list = useQuery({ queryKey: adminKeys.section('recruit', 'applications', rid, state, page, pageSize), queryFn: () => applicantPage(repos.recruit, rid, state, page, pageSize), placeholderData: keepPrevious })
  const data = list.data
  const items = data?.items
  useClampPage('page', page, list.isPlaceholderData ? undefined : data?.page, lp.set)
  const selection = useSelection<ApplicationRow>(JSON.stringify([rid, state]), rowKey)
  const compact = useCompactTable(1200)
  const headRef = useRef<HTMLHeadingElement>(null)
  const focusHead = () => requestAnimationFrame(() => headRef.current?.focus({ preventScroll: true }))
  const [open, setOpen] = useState<Open>(null)

  // ── 순서와 다음 할 일 ──
  const finals = interview.rows.filter((r) => r.result === 'PASS')
  const members = useQuery({
    queryKey: adminKeys.section('recruit', 'membersRegistered', rid, finals.map((r) => r.registered)),
    queryFn: () => membersRegistered(repos.recruit, rid, finals),
    enabled: !isDoc && interview.locked && interview.summary.pass > 0,
    retry: false,
  })
  const flow = reviewFlow({ stage, document: doc, interview, registered: members.data ?? null, closed: roundState(round, now) === 'CLOSED', onlyPending: state.result === 'PENDING', now })
  const docMailLeft = doc.locked ? withoutMail(doc) : []

  const change = useAction(async (changes: { aid: string; result: StageResult }[]) => {
    const r = await repos.recruit.changeResults(rid, stage, changes)
    await refresh()
    return r
  })
  const lock = useAction(async (locked: boolean, reason?: string) => {
    await repos.recruit.setStageLock(rid, stage, { locked, reason })
    await refresh()
  })
  const pickAll = useAction(() => allApplicants(repos.recruit, rid, state))
  const busy = change.pending || lock.pending

  const goStage = (to: Stage) => lp.set({ ...CLEAR, stage: stageParam(to) })
  const openFirst = () => {
    const first = items?.[0]
    if (first) navigate(adminPath.applicant(first.aid), { state: { list: lp.search } satisfies ApplicantLink })
  }

  /** 서류 결과를 아직 모르는 지원자가 있으면 면접 결과를 확정하거나 회원으로 등록하기 전에 알린다 */
  const docMailFirst = async () => {
    if (isDoc || docMailLeft.length === 0) return true
    const waiting = docMailLeft.filter((r) => r.mailStatus === 'NOT_SENT').length
    if (waiting) {
      const go = await confirm({ title: '서류 결과 메일을 먼저 보내 주세요', body: `${docMailLeft.length}명이 아직 서류 결과를 받지 못했습니다.`, confirmLabel: '서류 결과 메일 보내러 가기' })
      if (go) goStage('DOCUMENT')
      return false
    }
    return confirm({ title: '서류 결과를 받지 못한 지원자가 있습니다', body: `${docMailLeft.length}명에게 메일을 보내지 못했습니다. 서류 탭에서 이메일 주소를 확인하고 다시 보낼 수 있습니다.`, confirmLabel: '알리지 않고 계속하기', cancelLabel: '닫기' })
  }

  const askLock = async () => {
    if (!(await docMailFirst())) return
    const ok = await confirm({
      title: `${name} 결과를 확정할까요?`,
      points: [
        '확정한 결과를 바꾸려면 사유를 입력하고 확정을 해제해야 합니다.',
        ...(isDoc ? ['AI로 다시 채점할 수 없습니다.', '지원자에게는 아직 알리지 않습니다. 결과 메일은 확정한 뒤 따로 보냅니다.'] : ['지원자에게는 아직 알리지 않습니다. 결과 메일은 합격자를 회원으로 등록한 뒤 보냅니다.']),
      ],
      confirmLabel: `합격 ${summary.pass}명, 불합격 ${summary.fail}명으로 확정하기`,
    })
    if (!ok) return
    try {
      await lock.run(true)
      selection.clear()
      lp.set({ result: null, page: null })
      const next = isDoc ? (withoutSchedule(interview).length ? '이제 면접 일정을 정해 주세요.' : '이제 결과 메일을 보낼 수 있습니다.') : summary.pass ? '이제 합격자를 회원으로 등록해 주세요.' : '이제 최종 결과 메일을 보낼 수 있습니다.'
      toast.success(`${name} 결과를 확정했습니다. ${next}`)
      focusHead()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const act = async (what: FlowAct) => {
    if (what === 'document') goStage('DOCUMENT')
    else if (what === 'interview') goStage('INTERVIEW')
    else if (what === 'pending') lp.set({ ...CLEAR, result: RESULT_PARAM.PENDING })
    else if (what === 'first') openFirst()
    else if (what === 'lock') void askLock()
    else if (what === 'schedule') setOpen({ kind: 'schedule', aid: withoutSchedule(interview)[0].aid })
    else if (what === 'mail') setOpen({ kind: 'mail' })
    else if (what === 'register' && (await docMailFirst())) setOpen({ kind: 'register' })
  }

  // ── 골라서 한 번에 바꾸기 ──
  const setResults = async (result: StageResult) => {
    const rows = selection.rows
    const before = rows.filter((r) => !r.resultFixed && r.result !== result).map((r) => ({ aid: r.aid, result: r.result }))
    const booked = isDoc && result !== 'PASS' ? rows.filter((r) => r.interviewAt && !r.resultFixed).length : 0
    const to = `${RESULT_LABEL[result]}${directionParticle(RESULT_LABEL[result])}`
    if (booked) {
      const ok = await confirm({
        title: '면접 일정도 함께 삭제할까요?',
        body: `선택한 지원자 중 ${booked}명은 면접 일정이 있습니다. 서류 합격을 취소하면 면접 일정과 결과도 함께 삭제됩니다.`,
        confirmLabel: `${rows.length}명 ${to} 바꾸기`,
        tone: 'danger',
      })
      if (!ok) return
    }
    try {
      const updated = new Set<string>()
      let skipped = 0
      // 한 번에 바꿀 수 있는 수(500)를 넘으면 나눠서
      for (let i = 0; i < rows.length; i += RESULT_BATCH_MAX) {
        const r = await change.run(rows.slice(i, i + RESULT_BATCH_MAX).map((x) => ({ aid: x.aid, result })))
        r.updated.forEach((aid) => updated.add(aid))
        skipped += r.skipped.length
      }
      selection.clear()
      focusHead()
      const changed = before.filter((x) => updated.has(x.aid))
      const note = skipped ? ` 결과 메일을 받은 ${skipped}명은 바꾸지 않았습니다.` : ''
      if (changed.length === 0) return toast.info(`바뀐 결과가 없습니다.${note}`)
      // 지운 면접 일정은 되돌릴 수 없어 그때는 되돌리기를 두지 않는다
      const undo = !booked && changed.length <= RESULT_BATCH_MAX ? { label: '되돌리기', onClick: () => void change.run(changed).catch((e: unknown) => toast.error(errorMessage(e))) } : undefined
      toast.success(`${changed.length}명을 ${name} ${to} 바꿨습니다.${note}`, undo)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  const selectAll = async () => {
    try {
      selection.put(await pickAll.run())
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  const noChange = snap.locked ? '확정한 결과입니다. 바꾸려면 먼저 확정을 해제해 주세요.' : !isDoc && !doc.locked ? '서류 결과를 확정한 뒤 면접 결과를 정할 수 있습니다.' : null

  // ── 표 ──
  const link = (r: ApplicationRow): RowLink => ({ to: adminPath.applicant(r.aid), state: { list: lp.search } satisfies ApplicantLink })
  const person = (r: ApplicationRow) => (
    <RowTitle link={link(r)} sub={compact ? `${r.major}, ${trackLabel(r.track)}` : `${r.major}, ${r.maskedStudentId}`}>
      {r.name}
    </RowTitle>
  )
  const result = (r: ApplicationRow) => (
    <span className={s.result}>
      <StatusBadge tone={RESULT_TONE[r.result]}>{RESULT_LABEL[r.result]}</StatusBadge>
      {r.resultFixed && (
        <span className={s.fixed} title="결과 메일을 보내 바꿀 수 없습니다">
          <IconLock />
          <span className="visually-hidden">결과 메일을 보내 바꿀 수 없습니다</span>
        </span>
      )}
    </span>
  )
  const mail = (r: ApplicationRow) => (r.mailStatus === 'FAILED' ? <StatusBadge tone="danger">발송 실패</StatusBadge> : <span className={s.quiet}>{r.mailStatus === 'SENT' ? '발송 완료' : '-'}</span>)
  const score = (r: ApplicationRow) => (r.scoringStatus === 'DONE' && r.aiScore !== null ? r.aiScore : <span className={s.quiet}>{r.scoringStatus === 'FAILED' ? '채점 실패' : '채점 중'}</span>)
  const schedule = (r: ApplicationRow) =>
    r.mailStatus !== 'SENT' && (
      <Button variant="secondary" size="xs" aria-label={`${r.name} ${r.interviewAt ? '일정 수정' : '일정 정하기'}`} onClick={() => setOpen({ kind: 'schedule', aid: r.aid })}>
        {r.interviewAt ? '일정 수정' : '일정 정하기'}
      </Button>
    )
  const byDay = state.sort === 'interviewAt'
  const when = (r: ApplicationRow) => (r.interviewAt ? <b>{byDay ? formatClock(r.interviewAt) : `${formatShortDay(r.interviewAt)} ${formatClock(r.interviewAt)}`}</b> : <StatusBadge tone="warning">일정 없음</StatusBadge>)

  const nameColumn: Column<ApplicationRow> = { key: 'name', header: '지원자', rowHeader: true, cell: person }
  const trackColumn: Column<ApplicationRow>[] = compact ? [] : [{ key: 'track', header: '파트', width: '136px', nowrap: true, cell: (r) => trackLabel(r.track) }]
  const resultColumns: Column<ApplicationRow>[] = [
    { key: 'result', header: `${name} 결과`, width: '116px', nowrap: true, cell: result },
    { key: 'mail', header: '결과 메일', width: '112px', nowrap: true, cell: mail },
  ]
  const columns: Column<ApplicationRow>[] = isDoc
    ? [
        nameColumn,
        ...trackColumn,
        ...(compact ? [] : [{ key: 'submittedAt', header: '지원일', width: '116px', nowrap: true, cell: (r: ApplicationRow) => <span className={s.quiet}>{formatWhen(r.submittedAt, now)}</span> }]),
        { key: 'score', header: 'AI 참고 점수', width: '116px', align: 'end', nowrap: true, cell: score },
        ...resultColumns,
      ]
    : [
        { key: 'when', header: '면접 시각', width: byDay ? '104px' : '148px', nowrap: true, cell: when },
        nameColumn,
        ...trackColumn,
        ...resultColumns,
        { key: 'actions', header: '일정', hideHeader: true, width: '118px', align: 'end', cell: schedule },
      ]

  const filtered = !!state.q || !!state.track || state.result !== 'all'
  const reset = () => lp.set(CLEAR)
  const total = data?.total ?? 0
  const pagePicked = !!items?.length && items.every((r) => selection.selected.has(r.aid))
  const empty =
    summary.total === 0 ? (
      <EmptyState title="서류 합격자가 없습니다" description="서류 결과를 먼저 정해 주세요." action={<Button onClick={() => goStage('DOCUMENT')}>서류 결과 정하기</Button>} />
    ) : state.result === 'PENDING' && summary.pending === 0 ? (
      <EmptyState
        title="모든 결과를 정했습니다"
        description={snap.locked ? `${name} 결과를 확정했습니다.` : `이제 ${name} 결과를 확정할 수 있습니다.`}
        action={
          <Button variant="secondary" onClick={reset}>
            전체 지원자 보기
          </Button>
        }
      />
    ) : (
      <EmptyState
        title="검색 결과가 없습니다"
        description="검색어나 파트를 바꿔 보세요."
        action={
          filtered && (
            <Button variant="secondary" onClick={reset}>
              필터 초기화하기
            </Button>
          )
        }
      />
    )

  return (
    <>
      <h2 ref={headRef} tabIndex={-1} className={`visually-hidden ${frame.quiet}`}>
        {name} 지원자
      </h2>
      {summary.total > 0 && (
        <ReviewStrip steps={flow.steps}>
          {snap.locked && (
            <Button variant="secondary" disabled={busy} onClick={() => setOpen({ kind: 'unlock' })}>
              확정 해제하기
            </Button>
          )}
          {flow.next && (
            <Button busy={lock.pending} disabled={busy || (flow.next.act === 'first' && (list.isPlaceholderData || !items?.length))} onClick={() => void act(flow.next!.act)}>
              {flow.next.label}
            </Button>
          )}
        </ReviewStrip>
      )}
      {!isDoc && docMailLeft.length > 0 && (
        <div className={s.callRow}>
          <p>서류 결과 메일을 {docMailLeft.length}명에게 아직 보내지 않았습니다.</p>
          <Button variant="secondary" size="xs" onClick={() => goStage('DOCUMENT')}>
            서류 탭 보기
          </Button>
        </div>
      )}

      {selection.rows.length > 0 ? (
        <BulkBar count={selection.rows.length} unit="명" onClear={selection.clear} all={pagePicked && selection.rows.length < total ? { total, busy: pickAll.pending, onSelect: () => void selectAll() } : undefined}>
          {noChange ? (
            <span className={frame.soft}>{noChange}</span>
          ) : (
            (['PASS', 'FAIL', 'PENDING'] as const).map((r) => (
              <Button key={r} variant="secondary" size="sm" disabled={busy || pickAll.pending} onClick={() => void setResults(r)}>
                {RESULT_LABEL[r]}
                {directionParticle(RESULT_LABEL[r])} 바꾸기
              </Button>
            ))
          )}
        </BulkBar>
      ) : (
        summary.total > 0 && (
          <Toolbar
            start={
              <FilterTabs<ResultFilter>
                label={`${name} 결과`}
                options={[
                  { value: 'all', label: '전체', count: summary.total },
                  { value: 'PENDING', label: '미정', count: summary.pending },
                  { value: 'PASS', label: '합격', count: summary.pass },
                  { value: 'FAIL', label: '불합격', count: summary.fail },
                ]}
                value={state.result}
                onChange={(v) => lp.set({ result: v === 'all' ? null : RESULT_PARAM[v], page: null })}
              />
            }
            end={
              <>
                {round.tracks.length > 1 && <InlineSelect label="파트" width={176} options={[{ value: '', label: '전체' }, ...round.tracks.map((t) => ({ value: t, label: trackLabel(t) }))]} value={state.track} onChange={(v) => lp.set({ track: v || null, page: null })} />}
                <InlineSelect<ListSort> label="정렬" width={176} options={SORTS[stage]} value={state.sort} onChange={(v) => lp.set({ sort: sortParam(v), page: null })} />
                <SearchBox label="지원자 검색" placeholder="이름, 학과, 이메일 검색" value={state.q} onSearch={(v) => lp.set({ q: v || null, page: null })} />
              </>
            }
          />
        )
      )}
      {snap.rows.some((r) => r.mailStatus === 'SENT') && <p className={s.fine}>결과 메일을 받은 지원자의 결과는 바꿀 수 없습니다.</p>}

      <DataTable
        caption={`${name} 지원자 목록${data ? `, ${data.page}쪽` : ''}`}
        fixed
        columns={columns}
        rows={items}
        rowKey={rowKey}
        loading={list.isFetching}
        error={
          list.isError &&
          !data && (
            <>
              {errorMessage(list.error)}
              <Button variant="secondary" size="xs" onClick={() => void list.refetch()}>
                다시 불러오기
              </Button>
            </>
          )
        }
        empty={empty}
        onRowOpen={(r) => navigate(adminPath.applicant(r.aid), { state: link(r).state as ApplicantLink })}
        selection={{ selected: selection.selected, onChange: (ids) => selection.change(ids, items ?? []), label: (r) => `${r.name} 선택` }}
        minWidth={isDoc ? 640 : 680}
        groupOf={
          byDay
            ? (r) => {
                const key = dayKey(r)
                return {
                  key: key || 'none',
                  label: (
                    <>
                      {key ? formatShortDay(key) : '일정 없음'} <span className={s.groupCount}>{data?.days?.get(key) ?? 0}명</span>
                    </>
                  ),
                }
              }
            : undefined
        }
        phone={(r) => (
          <PhoneRow
            title={r.name}
            sub={isDoc ? `${r.major}, ${trackLabel(r.track)}` : `${r.interviewAt ? `${byDay ? '' : `${formatShortDay(r.interviewAt)} `}${formatClock(r.interviewAt)}` : '일정 없음'}, ${trackLabel(r.track)}`}
            end={<StatusBadge tone={RESULT_TONE[r.result]}>{RESULT_LABEL[r.result]}</StatusBadge>}
            link={link(r)}
            actions={!isDoc && schedule(r)}
          />
        )}
        footer={
          data && (
            <TablePager
              data={data}
              unit="명"
              label={`${name} 지원자 목록 쪽`}
              firstSize={BOARD_PAGE_SIZE}
              onPage={(n) => {
                lp.set({ page: n })
                focusHead()
              }}
              onPageSize={(n) => lp.set({ size: n === BOARD_PAGE_SIZE ? null : n, page: null })}
            />
          )
        }
      />

      {open?.kind === 'schedule' && <InterviewPanel key={open.aid} aid={open.aid} onClose={() => setOpen(null)} onSaved={refresh} />}
      {open?.kind === 'mail' && (
        <MailFlowDialog
          rid={rid}
          stage={stage}
          people={snap.rows}
          targets="ALL"
          list={lp.search}
          onClose={() => setOpen(null)}
          onInterview={
            isDoc && interview.summary.total > 0
              ? () => {
                  setOpen(null)
                  goStage('INTERVIEW')
                }
              : undefined
          }
        />
      )}
      {open?.kind === 'register' && <RegisterDialog rid={rid} cohort={round.cohort} people={finals} onClose={() => setOpen(null)} onMail={() => setOpen({ kind: 'mail' })} onSaved={() => Promise.all([refresh(), members.refetch()])} />}
      {open?.kind === 'unlock' && (
        <ReasonDialog
          title={`${name} 결과 확정을 해제할까요?`}
          description="결과를 다시 바꿀 수 있습니다. 이미 결과 메일을 받은 지원자의 결과는 바꿀 수 없습니다."
          label="해제 사유"
          help="해제한 사람과 사유가 이력에 남습니다."
          placeholder="예: 결과를 잘못 입력해 다시 정함"
          empty="해제 사유를 입력해 주세요."
          confirmLabel="확정 해제하기"
          limit={UNLOCK_REASON_MAX}
          onClose={() => setOpen(null)}
          onSubmit={async (reason) => {
            await lock.run(false, reason)
            setOpen(null)
            toast.success(`${name} 결과 확정을 해제했습니다.`)
          }}
        />
      )}
    </>
  )
}
