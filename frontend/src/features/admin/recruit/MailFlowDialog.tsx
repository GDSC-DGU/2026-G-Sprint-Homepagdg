import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useAction } from '../boards/useAction'
import { useNow } from '../dashboard/useNow'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import type { ApplicationRow, Stage } from '../data/recruit/applications'
import { EXCLUDE_LABEL, MAIL_FAILURE, MAIL_STAGE, STAGE_MAIL_LABEL, TEMPLATE_LABEL, mailErrorOf, type MailJob, type MailPreview, type MailTemplateKey } from '../data/recruit/mail'
import { toWhom } from '../data/recruit/review'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_MAILS_LIVE, sampleOnly } from '../sample'
import { adminPath } from '../screens'
import { Button, ButtonLink, Callout, Dialog, formatNumber } from '../ui'
import { MailBox } from './MailBox'
import { nameList } from './display'
import s from './applicants.module.css'

/** 진행 상황을 다시 묻는 간격 (밀리초) */
const POLL_MS = ADMIN_MAILS_LIVE ? 2000 : 500

/**
 * 결과를 아직 보지 못한 발송 작업. 보내는 중에 창을 닫았다 다시 열면 처음부터 묻지 않고 이어서 보여 준다 (같은 사람에게 두 번 보내지 않게).
 * 새로고침하면 잊는다. 그때는 이미 받은 사람을 서버가 뺀다.
 */
const unseen = new Map<string, string>()
const isGone = (e: unknown) => isAdminRepoError(e) && e.code === 'NOT_FOUND'

type Person = Pick<ApplicationRow, 'aid' | 'name' | 'result' | 'interviewAt'>

export interface MailFlowProps {
  rid: string
  /** 결과 전형 (면접이면 최종 결과 메일) */
  stage: Stage
  /** 받을 수 있는 사람들. 이름을 보여 주는 데 쓴다 */
  people: readonly Person[]
  /** 'ALL' 이면 그 전형 전체, 배열이면 그 지원자만 */
  targets: 'ALL' | string[]
  /** 상세로 갈 때 넘길 목록 주소 */
  list?: string
  onClose: () => void
  /** 서류 결과 메일을 모두 보낸 뒤 '면접 결과 정하기' */
  onInterview?: () => void
  /** 상세 화면에서 보낼 때: 이 지원자의 이메일 수정 (없으면 그 지원자의 상세로 간다) */
  onEmail?: () => void
}

/**
 * 결과 메일 보내기 (P-ARC-04 · 05, F-RCT-008, API-RCT-024~026): 내용 확인 → 보내는 중 → 끝(보내지 못한 사람 다시 보내기)을 한 팝업에서.
 * 발송은 서버가 이어서 하므로 창을 닫아도 끝까지 간다. 받은 지원자의 결과는 더 바꿀 수 없다.
 */
export function MailFlowDialog({ rid, stage, people, targets, list, onClose, onInterview, onEmail }: MailFlowProps) {
  const repos = useAdminRepos()
  const client = useQueryClient()
  const sameMail = JSON.stringify([rid, stage, targets])
  const [jobId, setJobId] = useState<string | null>(() => unseen.get(sameMail) ?? null)
  const [error, setError] = useState<string | null>(null)
  const body = { stage: MAIL_STAGE[stage], targets }
  const jobKey = adminKeys.section('recruit', 'mailJob', jobId)
  const job = useQuery({ queryKey: jobKey, queryFn: () => repos.recruit.getMailJob(jobId!), enabled: !!jobId, refetchInterval: (q) => (q.state.data?.status === 'DONE' || isGone(q.state.error) ? false : POLL_MS) })
  // 이어서 볼 작업이 사라졌으면(예시 데이터 초기화 등) 처음부터 묻는다
  const asking = !jobId || isGone(job.error)
  const preview = useQuery({ queryKey: adminKeys.section('recruit', 'mailPreview', rid, body), queryFn: () => repos.recruit.previewResultMails(rid, body), retry: false, enabled: asking })

  const send = useAction(() => repos.recruit.sendResultMails(rid, body))
  const resend = useAction((aids: string[]) => repos.recruit.resendMailJob(jobId!, aids))
  const phase = asking ? 'ask' : job.data?.status === 'DONE' ? 'done' : 'sending'

  // 단계가 바뀌면 누른 버튼이 사라지므로 [닫기]로 초점을 옮기고, 끝나면 지원자 목록도 새로 받는다
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (phase === 'ask') return
    closeRef.current?.focus()
    if (phase !== 'done') return
    unseen.delete(sameMail)
    void client.invalidateQueries({ queryKey: adminKeys.section('recruit') })
  }, [phase, client, sameMail])

  /** 보내는 중에 닫으면 지금까지 받은 사람이 목록에 보이게 */
  const close = () => {
    if (phase === 'sending') void client.invalidateQueries({ queryKey: adminKeys.section('recruit') })
    onClose()
  }

  const attempt = async (run: () => Promise<void>) => {
    setError(null)
    try {
      await run()
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  const start = () =>
    attempt(async () => {
      try {
        const { jobId: started } = await send.run()
        unseen.set(sameMail, started)
        setJobId(started)
      } catch (e) {
        // 응답을 받지 못했으면 이미 보내기 시작했을 수도 있다. 다시 누르기 전에 확인하게 한다
        if (!isAdminRepoError(e) || e.code !== 'NETWORK') throw e
        void client.invalidateQueries({ queryKey: adminKeys.section('recruit') })
        setError('메일을 보내기 시작했는지 확인하지 못했습니다. 창을 닫고 지원자 목록의 결과 메일 칸을 확인한 뒤 다시 보내 주세요.')
      }
    })
  const again = (aids: string[]) =>
    attempt(async () => {
      await resend.run(aids)
      unseen.set(sameMail, jobId!)
      await client.invalidateQueries({ queryKey: jobKey })
    })

  const name = STAGE_MAIL_LABEL[stage]
  const p = preview.data
  const total = p ? Object.values(p.counts).reduce((sum, n) => sum + (n ?? 0), 0) : 0
  const j = job.data
  const retry = (j?.failures ?? []).filter((f) => mailErrorOf(f.error) !== 'INVALID_EMAIL')
  const wrong = (j?.failures ?? []).filter((f) => mailErrorOf(f.error) === 'INVALID_EMAIL')

  const title =
    phase === 'ask' ? `${name}을 보낼까요?` : phase === 'sending' ? `${name}을 보내고 있습니다` : j!.sent ? `${formatNumber(j!.sent)}명에게 보냈습니다` : `${name}을 보내지 못했습니다`

  const closeButton = (
    <Button ref={closeRef} variant={phase === 'sending' ? 'secondary' : 'ghost'} disabled={send.pending} onClick={close}>
      닫기
    </Button>
  )
  const main =
    phase === 'ask' ? (
      total > 0 && (
        <Button busy={send.pending} onClick={() => void start()}>
          {formatNumber(total)}명에게 보내기
        </Button>
      )
    ) : phase === 'sending' ? null : retry.length ? (
      <Button busy={resend.pending} onClick={() => void again(retry.map((f) => f.aid))}>
        {toWhom(retry)} 다시 보내기
      </Button>
    ) : wrong.length ? (
      onEmail ? (
        <Button onClick={onEmail}>이메일 수정하기</Button>
      ) : (
      <ButtonLink to={adminPath.applicant(wrong[0].aid)} state={{ list, email: true }}>
        이메일 수정하기
      </ButtonLink>
      )
    ) : (
      onInterview && <Button onClick={onInterview}>면접 결과 정하기</Button>
    )

  return (
    <Dialog
      open
      onClose={close}
      size="md"
      title={title}
      description={phase === 'ask' ? `보낸 메일은 취소할 수 없고, 받은 지원자의 결과도 바꿀 수 없습니다.${ADMIN_MAILS_LIVE ? '' : sampleOnly(' 예시 화면이라 실제로 보내지는 않습니다.')}` : undefined}
      initialFocus={closeRef}
      footer={
        <>
          {closeButton}
          {main}
        </>
      }
    >
      {/* 단계가 바뀐 것을 화면 읽기 프로그램에 알린다 (제목이 바뀌는 것은 읽지 않아서) */}
      <p className="visually-hidden" role="status">
        {phase !== 'ask' && title}
      </p>
      <div className={s.stack}>
        {error && <Callout tone="danger">{error}</Callout>}
        {phase === 'ask' && (preview.isError ? <Callout tone="danger">{errorMessage(preview.error)}</Callout> : p ? <Ask p={p} total={total} stage={stage} people={people} targets={targets} /> : <p role="status">보낼 지원자와 메일 내용을 확인하고 있습니다.</p>)}
        {phase === 'sending' && (job.isError ? <Callout tone="danger">{errorMessage(job.error)}</Callout> : <Sending j={j} />)}
        {phase === 'done' && <Done j={j!} stage={stage} list={list} alone={retry.length === 0 && wrong.length === 1} />}
      </div>
    </Dialog>
  )
}

/** 보내기 전: 메일마다 누구에게 · 빠지는 사람 · 실제로 갈 내용 */
function Ask({ p, total, stage, people, targets }: { p: MailPreview; total: number; stage: Stage; people: readonly Person[]; targets: 'ALL' | string[] }) {
  const now = useNow()
  const [picked, setPicked] = useState<MailTemplateKey | null>(null)
  const out = new Set(p.excluded.map((x) => x.aid))
  const going = people.filter((x) => !out.has(x.aid) && (targets === 'ALL' || targets.includes(x.aid)))
  const keys: [MailTemplateKey, 'PASS' | 'FAIL'][] = stage === 'DOCUMENT' ? [['DOC_PASS', 'PASS'], ['DOC_FAIL', 'FAIL']] : [['FINAL_PASS', 'PASS'], ['FINAL_FAIL', 'FAIL']]
  const late = stage === 'DOCUMENT' ? going.filter((x) => x.result === 'PASS' && x.interviewAt && Date.parse(x.interviewAt) < now).length : 0
  const shown = p.previews.find((x) => x.templateKey === picked) ?? p.previews[0]
  // 이미 받은 사람은 수만, 받지 못하는 사람은 이유와 이름까지
  const sent = p.excluded.filter((x) => x.reason === 'ALREADY_SENT').length
  const reasons = [...new Set(p.excluded.map((x) => x.reason))].filter((r) => r !== 'ALREADY_SENT')
  return (
    <>
      {late > 0 && <Callout>면접 시각이 지난 지원자가 {late}명 있습니다. 면접 일정을 먼저 확인해 주세요.</Callout>}
      {p.quotaWarning && (
        <Callout>
          하루에 보낼 수 있는 메일은 약 {formatNumber(p.quotaWarning.dailyLimit)}건입니다. {formatNumber(p.quotaWarning.total)}명에게 보내면 일부가 실패할 수 있습니다.
        </Callout>
      )}
      <ul className={s.pairs}>
        {keys.map(
          ([key, result]) =>
            !!p.counts[key] && (
              <li key={key}>
                <span>
                  {TEMPLATE_LABEL[key]} 메일
                  <span className={s.pairNote}>{nameList(going.filter((x) => x.result === result).map((x) => x.name))}</span>
                </span>
                <b>{formatNumber(p.counts[key])}명</b>
              </li>
            ),
        )}
        {reasons.map((r) => {
          const rows = p.excluded.filter((x) => x.reason === r)
          const names = rows.flatMap((x) => people.find((y) => y.aid === x.aid)?.name ?? [])
          return (
            <li key={r}>
              <span>
                보내지 않음, {EXCLUDE_LABEL[r] ?? '그 밖의 이유'}
                {names.length > 0 && <span className={s.pairNote}>{nameList(names)}</span>}
              </span>
              <b>{formatNumber(rows.length)}명</b>
            </li>
          )
        })}
      </ul>
      {total === 0 && <p>지금 보낼 수 있는 지원자가 없습니다.</p>}
      {sent > 0 && total > 0 && targets === 'ALL' && <p className={s.fine}>이미 메일을 받은 {formatNumber(sent)}명에게는 다시 보내지 않습니다.</p>}
      {shown && (
        <section aria-labelledby="mail-shown">
          <div className={s.previewHead}>
            <h3 id="mail-shown">
              미리보기 <span>{shown.sampleName ? `${shown.sampleName}에게 보낼 메일` : '한 명에게 보낼 메일'}</span>
            </h3>
            {p.previews.length > 1 && (
              <div className={s.previewPick} role="group" aria-label="미리 볼 메일">
                {p.previews.map((x) => (
                  <button key={x.templateKey} type="button" className={s.pick} aria-pressed={x === shown} onClick={() => setPicked(x.templateKey)}>
                    {TEMPLATE_LABEL[x.templateKey]}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className={s.previewBox} tabIndex={0} role="region" aria-label={`${TEMPLATE_LABEL[shown.templateKey]} 메일 내용`}>
            <MailBox subject={shown.subject} body={shown.body} />
          </div>
          <ButtonLink variant="secondary" size="xs" to={adminPath.templates}>
            메일 문구 수정하러 가기
          </ButtonLink>
        </section>
      )}
    </>
  )
}

function Sending({ j }: { j: MailJob | undefined }) {
  const total = j?.total ?? 0
  const done = j ? j.sent + j.failed : 0
  return (
    <div>
      <div className={s.progress} role="progressbar" aria-label="메일 보내기" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <p className={s.progressText}>{total ? `${formatNumber(total)}명 중 ${formatNumber(Math.min(done + 1, total))}번째 지원자에게 보내고 있습니다.` : '보낼 준비를 하고 있습니다.'}</p>
      <p className={s.fine}>창을 닫아도 발송은 계속됩니다.</p>
    </div>
  )
}

/** alone: 이메일을 고칠 사람이 한 명뿐이라 아래 주황 버튼이 같은 일을 할 때 (줄에는 버튼을 두지 않는다) */
function Done({ j, stage, list, alone }: { j: MailJob; stage: Stage; list?: string; alone: boolean }) {
  if (j.failures.length === 0) return <p>{stage === 'DOCUMENT' ? '서류 결과 메일을 모두 보냈습니다.' : '최종 결과 메일을 모두 보냈습니다.'}</p>
  return (
    <div>
      {j.failures.some((f) => mailErrorOf(f.error) === 'MAIL_AUTH_FAILED') && <Callout tone="danger">동아리 Gmail 계정 연결이 끊겼습니다. 개발 담당자에게 다시 연결해 달라고 요청해 주세요.</Callout>}
      <h3 className={s.failTitle}>보내지 못한 지원자 {formatNumber(j.failures.length)}명</h3>
      <ul className={s.people}>
        {j.failures.map((f) => (
          <li key={f.aid}>
            <span>
              <b>{f.name}</b> {MAIL_FAILURE[mailErrorOf(f.error)]}
            </span>
            {mailErrorOf(f.error) === 'INVALID_EMAIL' && !alone && (
              <ButtonLink variant="secondary" size="xs" to={adminPath.applicant(f.aid)} state={{ list, email: true }} aria-label={`${f.name} 이메일 수정하기`}>
                이메일 수정하기
              </ButtonLink>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
