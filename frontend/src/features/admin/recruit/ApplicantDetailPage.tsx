import { useQuery } from '@tanstack/react-query'
import { useId, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { trackLabel } from '@/features/apply/data/rules'
import { keepParticle } from '@/lib/text'
import { useAction } from '../boards/useAction'
import { useNow } from '../dashboard/useNow'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { REASON_MAX, RESULT_LABEL, type ApplicationDetail, type ApplicationRow, type Stage } from '../data/recruit/applications'
import type { RoundProgress } from '../data/recruit/progress'
import { historyText, nextPending } from '../data/recruit/review'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath } from '../screens'
import { Button, ButtonLink, EmptyState, PageHeader, formatDateTimeLong, formatWhen, useToast } from '../ui'
import { IconChevron, IconExternal } from '../ui/icons'
import { EmailDialog } from './EmailDialog'
import { InterviewPanel } from './InterviewPanel'
import { MailFlowDialog } from './MailFlowDialog'
import { ReasonDialog } from './ReasonDialog'
import { ReviewDesk } from './ReviewDesk'
import { allApplicants, applicantIdFromPath, applicantsHref, readList, type ApplicantLink } from './applicantList'
import { useReviewDraft } from './useReviewDraft'
import { useRound, useRoundProgress } from './useRound'
import frame from './setup.module.css'
import s from './applicants.module.css'

/** 보던 목록의 순서. 결과를 바꿔 거르기에서 빠져도 '이전 · 다음'이 흔들리지 않게 처음 받은 순서를 붙잡아 둔다 */
interface Order {
  key: string
  ids: string[]
  /** 거른 결과의 이름 ('미정') */
  label: string
}

/**
 * 지원서 상세 (P-ARC-03, F-RCT-004~007, API-RCT-014 · 016 · 018 · 019 · 021 · 032 · 033). 왼쪽은 답변, 오른쪽은 심사 (ReviewDesk).
 * 목록에서 넘긴 조건(history state)으로 같은 순서를 만들어 이전 · 다음 지원자로 옮긴다. 넘긴 것이 없으면 최근 지원순 전체.
 */
export function ApplicantDetailPage() {
  const { pathname, state } = useLocation()
  const link = (state as ApplicantLink | null) ?? {}
  const aid = applicantIdFromPath(pathname) ?? ''
  const repos = useAdminRepos()
  const detail = useQuery({
    queryKey: adminKeys.section('recruit', 'application', aid),
    queryFn: () => repos.recruit.getApplication(aid),
    // 채점하는 동안에는 끝났는지 다시 묻는다
    refetchInterval: (q) => (['PENDING', 'RUNNING'].includes(q.state.data?.scoring.status ?? '') ? 3000 : false),
  })
  const a = detail.data

  const { rounds } = useRound()
  const [rid, setRid] = useState<string | null>(null)
  if (a && a.rid !== rid) setRid(a.rid)
  const progress = useRoundProgress(rounds.find((r) => r.rid === rid) ?? null)

  const [order, setOrder] = useState<Order | null>(null)
  const params = new URLSearchParams(link.list ?? '')
  const list = readList((k) => params.get(k))
  const key = `${rid}|${JSON.stringify(list)}`
  const rows = useQuery({ queryKey: adminKeys.section('recruit', 'applicantOrder', key), queryFn: () => allApplicants(repos.recruit, rid!, list), enabled: !!rid && order?.key !== key })
  if (rid && rows.data && order?.key !== key) setOrder({ key, ids: rows.data.map((r) => r.aid), label: list.result === 'all' ? '' : RESULT_LABEL[list.result] })

  const back = { to: applicantsHref(link.list), label: '지원자 목록' }
  if (!a) {
    const code = isAdminRepoError(detail.error) ? detail.error.code : null
    const missing = code === 'NOT_FOUND'
    const later = code === 'NOT_READY'
    // 옮겨 가는 동안에도 누구인지 보이게 (목록에서 아는 이름)
    const known = detail.isError ? undefined : progress.data?.document?.rows.find((r) => r.aid === aid)
    return (
      <>
        <PageHeader back={back} title={known?.name ?? '지원서'} description={known && `${known.major}, ${trackLabel(known.track)} 파트`} />
        {detail.isError ? (
          <EmptyState
            title={missing ? '지원서를 찾을 수 없습니다' : later ? '지원자 기능을 준비하고 있습니다' : '지원서를 불러오지 못했습니다'}
            description={missing ? '삭제했거나 주소가 올바르지 않습니다.' : later ? '서버가 준비되면 지원서를 볼 수 있습니다.' : errorMessage(detail.error)}
            action={missing || later ? <ButtonLink to={back.to}>지원자 목록 보기</ButtonLink> : <Button onClick={() => void detail.refetch()}>다시 불러오기</Button>}
          />
        ) : (
          <p className={frame.loading} role="status">
            불러오는 중입니다
          </p>
        )}
      </>
    )
  }
  return (
    <Detail
      key={a.aid}
      a={a}
      link={link}
      order={order?.key === key ? order : null}
      waiting={order?.key !== key && !rows.isError}
      progress={progress.data ?? null}
      refresh={() => Promise.all([detail.refetch({ cancelRefetch: false }), progress.refetch({ cancelRefetch: false })])}
      refreshList={() => progress.refetch({ cancelRefetch: false })}
    />
  )
}

type Open = { kind: 'email' | 'schedule' | 'delete' } | { kind: 'mail'; stage: Stage } | null

function Detail({ a, link, order, waiting, progress, refresh, refreshList }: { a: ApplicationDetail; link: ApplicantLink; order: Order | null; waiting: boolean; progress: RoundProgress | null; refresh: () => Promise<unknown>; refreshList: () => Promise<unknown> }) {
  const repos = useAdminRepos()
  const navigate = useNavigate()
  const toast = useToast()
  const now = useNow()
  const [open, setOpen] = useState<Open>(link.email ? { kind: 'email' } : null)
  const [contact, setContact] = useState(!!link.email)
  const [history, setHistory] = useState(false)
  const review = useReviewDraft(a, refresh)
  const remove = useAction(async (reason: string) => {
    await repos.recruit.deleteApplication(a.aid, reason)
    await refreshList()
  })

  const docRows = progress?.document?.rows
  const intRows = progress?.interview?.rows
  // 목록에서 온 순서에서 삭제한 사람은 빼고, 이 지원자가 없으면(다른 묶음에서 넘어옴) 최근 지원순 전체로
  const live = docRows && new Set(docRows.map((r) => r.aid))
  const known = order?.ids.filter((id) => !live || live.has(id)) ?? []
  const listed = known.includes(a.aid)
  const ids = listed ? known : (docRows?.map((r) => r.aid) ?? [])
  // 순서를 받는 중에는 다른 순서를 잠깐 보여 주지 않는다
  const at = waiting ? -1 : ids.indexOf(a.aid)
  const go = (aid: string | undefined) => aid && navigate(adminPath.applicant(aid), { state: { list: link.list } satisfies ApplicantLink })

  // 서류 결과를 확정했으면 다음은 면접 결과
  const stage: Stage = progress?.document?.locked ? 'INTERVIEW' : 'DOCUMENT'
  const pool: readonly ApplicationRow[] = (stage === 'DOCUMENT' ? docRows : intRows) ?? []
  const next = nextPending(a.aid, ids, pool)

  const me = a.applicant
  const failed = (['INTERVIEW', 'DOCUMENT'] as const).find((x) => a.stages[x].mailStatus === 'FAILED' && a.locks[x].locked)
  const person = (x: Stage) => [{ aid: a.aid, name: me.name, result: a.stages[x].result, interviewAt: a.stages.INTERVIEW.interviewAt }]

  return (
    <>
      <PageHeader
        back={{ to: applicantsHref(link.list), label: '지원자 목록' }}
        title={me.name}
        description={`${me.major}, ${trackLabel(a.track)} 파트, ${formatWhen(a.submittedAt, now)} 지원`}
        actions={
          <>
            <span className={s.position}>{at < 0 ? '\u00a0' : `${listed && order?.label ? `${order.label} ` : ''}${ids.length}명 중 ${at + 1}번째`}</span>
            <Button variant="secondary" disabled={at <= 0} onClick={() => go(ids[at - 1])}>
              이전 지원자
            </Button>
            <Button variant="secondary" disabled={at < 0 || at === ids.length - 1} onClick={() => go(ids[at + 1])}>
              다음 지원자
            </Button>
          </>
        }
      />
      <div className={s.contact}>
        <Fold open={contact} onToggle={() => setContact(!contact)} label={contact ? '연락 정보 접기' : '연락 정보 보기'}>
          <dl>
            <div>
              <dt>학번</dt>
              <dd>{me.studentId}</dd>
            </div>
            <div>
              <dt>이메일</dt>
              <dd>
                <span>{me.email}</span>
                <Button variant="secondary" size="xs" aria-label="이메일 수정" onClick={() => setOpen({ kind: 'email' })}>
                  수정
                </Button>
              </dd>
            </div>
            <div>
              <dt>연락처</dt>
              <dd>{me.phone || '-'}</dd>
            </div>
            {a.stages.INTERVIEW.result === 'PASS' && (
              <div>
                <dt>회원 등록</dt>
                <dd>{a.registered ? '등록 완료' : '등록 전'}</dd>
              </div>
            )}
          </dl>
        </Fold>
      </div>

      <div className={s.detail}>
        <div className={s.paper}>
          <section aria-label="지원서 답변" className={s.answers}>
            {a.answers.length === 0 && <p className={s.quiet}>답변이 없습니다.</p>}
            {a.answers.map((q) => (
              <article key={q.questionId}>
                <h2>{keepParticle(q.title)}</h2>
                {!q.value.trim() ? (
                  <p className={s.quiet}>답변하지 않았습니다.</p>
                ) : q.type === 'URL' && /^https?:\/\//i.test(q.value) ? (
                  <a href={q.value} target="_blank" rel="noopener noreferrer">
                    <span>{q.value}</span>
                    <IconExternal />
                    <span className="visually-hidden"> (새 창)</span>
                  </a>
                ) : (
                  <p>{q.value}</p>
                )}
              </article>
            ))}
          </section>
          <div className={s.history}>
            <Fold
              open={history}
              onToggle={() => setHistory(!history)}
              label={`처리 이력 ${a.history.length}건`}
              end={
                <Button variant="dangerLine" size="xs" onClick={() => (a.registered ? toast.info('회원으로 등록한 지원자의 지원서는 삭제할 수 없습니다.') : setOpen({ kind: 'delete' }))}>
                  지원서 삭제하기
                </Button>
              }
            >
              <ol>
                {a.history.map((h, i) => (
                  <li key={`${h.at}-${i}`}>
                    <span title={formatDateTimeLong(h.at)}>{formatWhen(h.at, now)}</span>
                    <span>{h.actorName}</span>
                    <span>{historyText(h)}</span>
                  </li>
                ))}
              </ol>
            </Fold>
          </div>
        </div>

        <ReviewDesk
          a={a}
          review={review}
          criteria={progress?.criteria ?? null}
          refresh={refresh}
          onSchedule={() => setOpen({ kind: 'schedule' })}
          onEmail={() => setOpen({ kind: 'email' })}
          onResend={(x) => setOpen({ kind: 'mail', stage: x })}
          next={
            progress?.document && {
              stage,
              left: next.left,
              mine: pool.some((r) => r.aid === a.aid && r.result === 'PENDING'),
              allLocked: !!progress.interview?.locked,
              onNext: next.aid ? () => go(next.aid!) : null,
              listHref: `${adminPath.applicants}?rid=${encodeURIComponent(a.rid)}${stage === 'INTERVIEW' ? '&stage=interview' : ''}`,
            }
          }
        />
      </div>

      {open?.kind === 'email' && (
        <EmailDialog
          a={a}
          onClose={() => setOpen(null)}
          onSaved={async () => {
            await refresh()
            setOpen(null)
            if (failed) toast.success('이메일을 수정했습니다. 결과 메일을 다시 보내 주세요.', { label: '다시 보내기', onClick: () => setOpen({ kind: 'mail', stage: failed }) })
            else toast.success('이메일을 수정했습니다. 다음 메일부터 새 주소로 보냅니다.')
          }}
        />
      )}
      {open?.kind === 'schedule' && <InterviewPanel aid={a.aid} onClose={() => setOpen(null)} onSaved={refresh} />}
      {open?.kind === 'mail' && <MailFlowDialog rid={a.rid} stage={open.stage} people={person(open.stage)} targets={[a.aid]} list={link.list} onClose={() => setOpen(null)} onEmail={() => setOpen({ kind: 'email' })} />}
      {open?.kind === 'delete' && (
        <ReasonDialog
          title={`${me.name}의 지원서를 삭제할까요?`}
          description="지원자 목록과 집계에서 제외되며, 되돌릴 수 없습니다."
          label="삭제 사유"
          help="삭제한 사람과 사유가 이력에 남습니다."
          placeholder="예: 같은 사람이 두 번 제출함"
          empty="삭제 사유를 입력해 주세요."
          confirmLabel="지원서 삭제하기"
          limit={REASON_MAX}
          danger
          onClose={() => setOpen(null)}
          onSubmit={async (reason) => {
            await remove.run(reason)
            review.discard()
            toast.success(`${me.name}의 지원서를 삭제했습니다.`)
            const after = ids[at + 1] ?? ids[at - 1]
            if (after) go(after)
            else navigate(applicantsHref(link.list))
          }}
        />
      )}
    </>
  )
}

/** 접었다 펴는 한 줄: 글자 버튼과 꺾쇠. end 는 같은 줄 오른쪽 */
function Fold({ open, onToggle, label, end, children }: { open: boolean; onToggle: () => void; label: string; end?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <>
      <div className={s.foldRow}>
        <button type="button" className={s.fold} aria-expanded={open} aria-controls={open ? id : undefined} onClick={onToggle}>
          {label}
          <IconChevron dir={open ? 'up' : 'down'} />
        </button>
        {end}
      </div>
      {open && <div id={id}>{children}</div>}
    </>
  )
}
