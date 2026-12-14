import { sampleOnly } from '../sample'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminKeys, errorMessage, useAdminRepos } from '../data'
import { STAGE_LABEL, type Stage } from '../data/recruit/applications'
import { EXCLUDE_LABEL, MAIL_STAGE, mailErrorLabel, STAGE_MAIL_LABEL, TEMPLATE_LABEL, type ExcludeReason, type MailJob, type MailPreview, type MailTemplateKey } from '../data/recruit/mail'
import { adminPath } from '../screens'
import { Dialog, StatusBadge, formatNumber } from '../ui'
import { Button, DialogError, TableBox } from './badges'
import { useAction } from './hooks'
import s from './recruit.module.css'

const KEYS: Record<Stage, readonly MailTemplateKey[]> = { DOCUMENT: ['DOC_PASS', 'DOC_FAIL'], INTERVIEW: ['FINAL_PASS', 'FINAL_FAIL'] }
/** 진행 상황을 다시 묻는 간격 (밀리초) */
const POLL_MS = 500

export interface MailFlowProps {
  rid: string
  /** 결과 전형 (면접 전형 = 최종 결과 메일) */
  stage: Stage
  /** 'ALL' 이면 그 전형 전체, 배열이면 그 지원자만 (상세의 [다시 보내기]) */
  targets: 'ALL' | string[]
  onClose: () => void
}

/**
 * 결과 메일 보내기 (P-ARC-04 · 05, F-RCT-008, API-RCT-024~026): 미리보기 → 발송 → 진행 상황 · 실패한 사람 다시 보내기를 한 팝업에서.
 * 발송은 서버가 이어서 하므로 팝업을 닫아도 끝까지 간다. 성공한 지원자는 그 전형 결과가 고정된다.
 */
export function MailFlowDialog({ rid, stage, targets, onClose }: MailFlowProps) {
  const [jobId, setJobId] = useState<string | null>(null)
  const mailName = STAGE_MAIL_LABEL[stage]
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={jobId ? `${mailName} 발송` : `${mailName} 보내기`}
      description={
        jobId
          ? '팝업을 닫아도 발송은 이어집니다. 끝나면 지원자 목록의 결과 메일 칸에 보입니다.'
          : `${STAGE_LABEL[stage]} 결과대로 템플릿을 골라 보냅니다. 보내기 전에 대상과 내용을 확인해 주세요.${sampleOnly(' 예시 화면이라 실제로 메일을 보내지 않습니다.')}`
      }
      footer={
        jobId ? (
          <Button variant="secondary" onClick={onClose}>
            닫기
          </Button>
        ) : undefined
      }
    >
      {jobId ? <JobView jobId={jobId} /> : <Preview rid={rid} stage={stage} targets={targets} onCancel={onClose} onStarted={setJobId} />}
    </Dialog>
  )
}

// ── 미리보기 (dryRun) ──

function Preview({ rid, stage, targets, onCancel, onStarted }: Omit<MailFlowProps, 'onClose'> & { onCancel: () => void; onStarted: (jobId: string) => void }) {
  const repos = useAdminRepos()
  const base = useId()
  const body = { stage: MAIL_STAGE[stage], targets }
  const preview = useQuery({ queryKey: adminKeys.section('recruit', 'mailPreview', rid, body), queryFn: () => repos.recruit.previewResultMails(rid, body), retry: false })
  const send = useAction(() => repos.recruit.sendResultMails(rid, body))
  const [error, setError] = useState<string | null>(null)
  const p = preview.data
  const total = p ? Object.values(p.counts).reduce((sum, n) => sum + (n ?? 0), 0) : 0

  const start = async () => {
    setError(null)
    try {
      const r = await send.run()
      onStarted(r.jobId)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  if (preview.isError) {
    return (
      <>
        <DialogError message={errorMessage(preview.error)} />
        <div className={s.composeFoot}>
          <span />
          <div className={s.composeActions}>
            <Button variant="secondary" onClick={onCancel}>
              닫기
            </Button>
          </div>
        </div>
      </>
    )
  }
  if (!p) return <p role="status">보낼 대상과 메일 내용을 확인하는 중입니다…</p>

  return (
    <>
      <ul className={s.statTiles} aria-label="템플릿별 보낼 사람">
        {KEYS[stage].map((k) => (
          <li key={k}>
            <span className={s.statLabel}>{TEMPLATE_LABEL[k]}</span>
            <span className={`num ${s.statValue}`}>{formatNumber(p.counts[k] ?? 0)}</span>
          </li>
        ))}
        <li>
          <span className={s.statLabel}>제외</span>
          <span className={`num ${s.statValue}`}>{formatNumber(p.excluded.length)}</span>
        </li>
      </ul>
      {p.quotaWarning && (
        <p className={s.warnLine}>
          <StatusBadge tone="warning">일일 한도</StatusBadge> 보낼 사람 {formatNumber(p.quotaWarning.total)}명이 Gmail 하루 발송 한도(약 {formatNumber(p.quotaWarning.dailyLimit)}명)를 넘어 일부가 실패할 수 있습니다.
        </p>
      )}
      {p.excluded.length > 0 && <Excluded list={p.excluded} />}
      {p.previews.length > 0 && <Previews id={base} previews={p.previews} />}

      <p className={`${s.muted} ${s.sendNote}`}>발송에 성공한 지원자는 {STAGE_LABEL[stage]} 결과가 고정되어 더 바꿀 수 없습니다. 실패한 지원자는 고정되지 않으며 다시 보낼 수 있습니다.</p>
      <DialogError message={error} />
      <div className={s.composeFoot}>
        <p className={s.composeTotal}>
          보낼 사람 <strong className="num">{formatNumber(total)}</strong>명
        </p>
        <div className={s.composeActions}>
          <Button variant="secondary" onClick={onCancel} disabled={send.pending}>
            취소
          </Button>
          <Button busy={send.pending} disabledReason={send.pending ? undefined : total === 0 ? '보낼 대상이 없습니다.' : undefined} onClick={() => void start()}>
            {formatNumber(total)}명에게 보내기
          </Button>
        </div>
      </div>
    </>
  )
}

/** 제외된 사람: 사유별 인원 + 펼치면 이름 */
function Excluded({ list }: { list: MailPreview['excluded'] }) {
  const groups = new Map<ExcludeReason, string[]>()
  for (const x of list) groups.set(x.reason, [...(groups.get(x.reason) ?? []), x.name || x.aid])
  return (
    <details className={s.excludedBox}>
      <summary>
        제외 {formatNumber(list.length)}명 ·{' '}
        {[...groups]
          .map(([r, names]) => `${EXCLUDE_LABEL[r]} ${names.length}`)
          .join(' · ')}
      </summary>
      <dl className={s.excludedList}>
        {[...groups].map(([r, names]) => (
          <div key={r}>
            <dt>{EXCLUDE_LABEL[r]}</dt>
            <dd>{names.join(', ')}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

function Previews({ id, previews }: { id: string; previews: MailPreview['previews'] }) {
  const [key, setKey] = useState<MailTemplateKey>(previews[0].templateKey)
  const p = previews.find((x) => x.templateKey === key) ?? previews[0]
  return (
    <section className={s.mailPreview} aria-labelledby={`${id}-pv`}>
      <div className={s.mailPreviewHead}>
        <h3 id={`${id}-pv`} className={s.mailPreviewTitle}>
          미리보기
        </h3>
        {previews.length > 1 && (
          <div className={s.pager} role="group" aria-label="미리볼 템플릿">
            {previews.map((x) => (
              <Button key={x.templateKey} variant={x.templateKey === p.templateKey ? 'primary' : 'secondary'} size="xs" aria-pressed={x.templateKey === p.templateKey} onClick={() => setKey(x.templateKey)}>
                {TEMPLATE_LABEL[x.templateKey]}
              </Button>
            ))}
          </div>
        )}
      </div>
      <div className={s.mailBox} tabIndex={0} role="region" aria-label={`${TEMPLATE_LABEL[p.templateKey]} 메일 미리보기`}>
        <p className={s.mailTo}>
          {TEMPLATE_LABEL[p.templateKey]} · 받는 사람 예: {p.sampleName}
        </p>
        <p className={s.mailSubject}>{p.subject}</p>
        <div className={s.mailBody}>{p.body}</div>
      </div>
    </section>
  )
}

// ── 진행 상황 · 다시 보내기 ──

function JobView({ jobId }: { jobId: string }) {
  const repos = useAdminRepos()
  const qc = useQueryClient()
  const key = adminKeys.section('recruit', 'mailJob', jobId)
  const job = useQuery({ queryKey: key, queryFn: () => repos.recruit.getMailJob(jobId), refetchInterval: (q) => (q.state.data?.status === 'DONE' ? false : POLL_MS) })
  const resend = useAction((aids?: string[]) => repos.recruit.resendMailJob(jobId, aids))
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const running = job.data?.status !== 'DONE'

  // 보내는 중 ↔ 끝남이 바뀌면 그 제목으로 초점 (누른 버튼이 사라져 초점을 잃지 않게)
  useEffect(() => {
    if (job.data) headingRef.current?.focus()
  }, [running, job.data])

  const again = async (aids?: string[]) => {
    setError(null)
    setBusy(aids?.[0] ?? 'all')
    try {
      await resend.run(aids)
      await qc.invalidateQueries({ queryKey: key })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  if (!job.data) return job.isError ? <DialogError message={errorMessage(job.error)} /> : <p role="status">발송 작업을 불러오는 중입니다…</p>
  const j: MailJob = job.data
  const done = j.sent + j.failed
  const authFailed = j.failures.some((f) => f.error === 'MAIL_AUTH_FAILED')

  if (running) {
    return (
      <div className={s.progressBox}>
        <h3 ref={headingRef} tabIndex={-1} className={s.batchHeading}>
          {j.attempt > 1 ? '다시 보내는 중' : '보내는 중'} · {formatNumber(done)} / {formatNumber(j.total)}명
        </h3>
        <div className={s.progress} role="progressbar" aria-label="메일 발송 진행" aria-valuemin={0} aria-valuemax={j.total} aria-valuenow={done} aria-valuetext={`${j.total}명 중 ${done}명 처리`}>
          <span style={{ width: `${j.total ? (done / j.total) * 100 : 0}%` }} />
        </div>
        <p className={s.muted}>
          성공 <span className="num">{j.sent}</span> · 실패 <span className="num">{j.failed}</span>
        </p>
      </div>
    )
  }

  return (
    <div className={s.resultBox}>
      <h3 ref={headingRef} tabIndex={-1} className={s.batchHeading}>
        발송을 마쳤습니다{j.attempt > 1 ? ` (${j.attempt}번째 시도까지)` : ''}
      </h3>
      <p className="visually-hidden" role="status">
        발송을 마쳤습니다. 전체 {j.total}명, 성공 {j.sent}명, 실패 {j.failed}명.
      </p>
      <ul className={s.statTiles} aria-label="발송 건수">
        <li>
          <span className={s.statLabel}>전체</span>
          <span className={`num ${s.statValue}`}>{formatNumber(j.total)}</span>
        </li>
        <li>
          <span className={s.statLabel}>성공</span>
          <span className={`num ${s.statValue}`}>{formatNumber(j.sent)}</span>
        </li>
        <li data-tone={j.failed ? 'danger' : undefined}>
          <span className={s.statLabel}>실패</span>
          <span className={`num ${s.statValue}`}>{formatNumber(j.failed)}</span>
        </li>
      </ul>

      {j.failures.length === 0 ? (
        <p className={s.allSent}>
          <StatusBadge tone="success">모두 보냄</StatusBadge> 실패한 메일이 없습니다. 받은 지원자의 결과는 고정되었습니다.
        </p>
      ) : (
        <>
          {authFailed && (
            <p className={s.warnLine} role="alert">
              <StatusBadge tone="danger">Gmail 연결</StatusBadge> {mailErrorLabel('MAIL_AUTH_FAILED')}
            </p>
          )}
          <div className={s.failHead}>
            <h4 className={s.failTitle}>발송 실패 {j.failures.length}명</h4>
            <Button variant="secondary" size="xs" busy={busy === 'all'} disabled={!!busy && busy !== 'all'} onClick={() => void again()}>
              실패한 {j.failures.length}명 모두 다시 보내기
            </Button>
          </div>
          <TableBox label="발송 실패 목록">
            <table className={s.simpleTable}>
              <caption className="visually-hidden">발송 실패 목록</caption>
              <thead>
                <tr>
                  <th scope="col">이름</th>
                  <th scope="col">실패 사유</th>
                  <th scope="col">
                    <span className="visually-hidden">다시 보내기</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {j.failures.map((f) => (
                  <tr key={f.aid}>
                    <th scope="row" className={s.nowrap}>
                      <Link className={s.nameLink} to={adminPath.applicant(f.aid)}>
                        {f.name}
                      </Link>
                    </th>
                    <td className={s.reasonCell}>{mailErrorLabel(f.error)}</td>
                    <td>
                      <Button variant="secondary" size="xs" aria-label={`${f.name} 다시 보내기`} busy={busy === f.aid} disabled={!!busy && busy !== f.aid} onClick={() => void again([f.aid])}>
                        다시 보내기
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableBox>
          <p className={s.muted}>주소 오류는 이름을 눌러 지원서 상세에서 이메일을 고친 뒤 다시 보내 주세요. 다시 보낼 때는 지원서의 지금 이메일로, 처음 발송 때 템플릿 버전으로 보냅니다.</p>
        </>
      )}
      <DialogError message={error} />
    </div>
  )
}
