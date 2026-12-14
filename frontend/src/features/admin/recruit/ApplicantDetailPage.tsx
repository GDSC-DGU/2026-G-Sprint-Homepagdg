import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { trackLabel } from '@/features/apply/data/rules'
import { adminKeys, errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import { STAGE_LABEL, type ApplicationDetail } from '../data/recruit/applications'
import { ButtonLink, Dialog, EmptyState, PageHeader, Panel, StatusBadge, TextArea, formatDateTimeLong, useToast } from '../ui'
import { InterviewPanel } from './InterviewPanel'
import { EmailDialog, ResultPanel } from './ResultPanel'
import { ReviewPanel } from './ReviewPanel'
import { ScorePanel } from './ScorePanel'
import { Button, DialogError, FixedBadge, StageResultBadge, TableBox } from './badges'
import { applicantIdFromPath, applicantsHref, useAction, type ApplicantLinkState } from './hooks'
import s from './recruit.module.css'

/**
 * 지원서 상세 (P-ARC-03, F-RCT-005~007, API-RCT-017).
 * 위: 학번 · 학과 · 이메일[수정] · 연락처 · 파트 · 지원일 · 전형별 결과. 왼쪽: 응답 전체(제출한 지원폼 버전의 질문 순서) · 운영진 검토.
 * 오른쪽: AI 점수 · 전형 결과 · 면접 일정(서류 합격자만). 아래: 처리 이력 · [지원서 삭제].
 * [지원자 목록]으로 돌아가면 직전 목록의 전형 · 결과 · 검색어 · 정렬 · 페이지가 그대로다 (목록 상태를 주소로 넘김).
 */
export function ApplicantDetailPage() {
  const { pathname, state } = useLocation()
  const aid = applicantIdFromPath(pathname) ?? ''
  const back = { to: applicantsHref((state as ApplicantLinkState | null)?.listSearch), label: '지원자 목록' }
  const repos = useAdminRepos()
  const detail = useQuery({ queryKey: adminKeys.section('recruit', 'application', aid), queryFn: () => repos.recruit.getApplication(aid) })
  const a = detail.data

  if (detail.isError && !a) {
    const missing = isAdminRepoError(detail.error) && detail.error.code === 'NOT_FOUND'
    return (
      <>
        <PageHeader back={back} title="지원서 상세" />
        <EmptyState
          title={missing ? '지원서를 찾을 수 없습니다.' : '지원서를 불러오지 못했습니다.'}
          description={missing ? '삭제되었거나 주소가 잘못되었을 수 있습니다.' : errorMessage(detail.error)}
          action={<ButtonLink to={back.to}>지원자 목록으로</ButtonLink>}
        />
      </>
    )
  }
  if (!a) {
    return (
      <>
        <PageHeader back={back} title="지원서 상세" />
        <p className={s.loading} role="status">
          지원서를 불러오는 중입니다…
        </p>
      </>
    )
  }
  return <Detail key={a.aid} a={a} back={back} />
}

function Detail({ a, back }: { a: ApplicationDetail; back: { to: string; label: string } }) {
  const [emailOpen, setEmailOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const docPassed = a.stages.DOCUMENT.result === 'PASS'

  return (
    <>
      <PageHeader back={back} title={a.applicant.name} meta={`${trackLabel(a.track)} · 지원 ${formatDateTimeLong(a.submittedAt)}`} />

      <section className={s.facts} aria-label="지원자 정보">
        <dl className={s.factList}>
          <div>
            <dt>학번</dt>
            <dd className="num">{a.applicant.studentId}</dd>
          </div>
          <div>
            <dt>학과</dt>
            <dd>{a.applicant.major}</dd>
          </div>
          <div>
            <dt>이메일</dt>
            <dd className={s.inline}>
              <span className={s.breakAll}>{a.applicant.email}</span>
              <Button variant="secondary" size="xs" onClick={() => setEmailOpen(true)}>
                이메일 수정
              </Button>
            </dd>
          </div>
          <div>
            <dt>연락처</dt>
            <dd className="num">{a.applicant.phone || <span className={s.dash}>-</span>}</dd>
          </div>
          <div>
            <dt>파트</dt>
            <dd>{trackLabel(a.track)}</dd>
          </div>
          {(['DOCUMENT', 'INTERVIEW'] as const).map((stage) => (
            <div key={stage}>
              <dt>{STAGE_LABEL[stage]}</dt>
              <dd className={s.inline}>
                {stage === 'INTERVIEW' && !docPassed ? (
                  <span className={s.dash}>-</span>
                ) : (
                  <>
                    <StageResultBadge stage={stage} result={a.stages[stage].result} />
                    {a.stages[stage].resultFixed && <FixedBadge />}
                  </>
                )}
              </dd>
            </div>
          ))}
          {docPassed && a.stages.INTERVIEW.result === 'PASS' && (
            <div>
              <dt>회원 등록</dt>
              <dd>{a.registered ? <StatusBadge tone="success">등록됨</StatusBadge> : <span className={s.sub}>등록 전</span>}</dd>
            </div>
          )}
        </dl>
      </section>

      <div className={s.detailGrid}>
        <div className={s.detailMain}>
          <Panel title="지원서 응답" description="지원자가 제출한 지원폼의 질문 순서대로 보여 줍니다.">
            {a.answers.length === 0 ? (
              <p className={s.muted}>응답이 없습니다.</p>
            ) : (
              <dl className={s.answers}>
                {a.answers.map((q, i) => (
                  <div key={q.questionId} className={s.answer}>
                    <dt>
                      <span className={`num ${s.answerNo}`}>{i + 1}</span>
                      {q.title}
                    </dt>
                    <dd>{q.value.trim() ? <span className={s.answerText}>{q.value}</span> : <span className={s.muted}>(답하지 않음)</span>}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Panel>
          <ReviewPanel key={a.reviews.map((r) => r.updatedAt).join()} a={a} />
        </div>
        <div className={s.detailSide}>
          <ScorePanel a={a} />
          <ResultPanel a={a} />
          {docPassed && <InterviewPanel a={a} />}
        </div>
      </div>

      <Panel
        title="처리 이력"
        description="접수 · 채점 · 결과 변경 · 전형 확정 · 면접 일정 · 이메일 수정 · 검토 메모를 최신순으로 보여 줍니다. 이력은 고치거나 지울 수 없습니다."
        flush
        className={s.historyPanel}
      >
        {a.history.length === 0 ? (
          <EmptyState title="처리 이력이 없습니다." />
        ) : (
          <TableBox label="처리 이력">
            <table className={`${s.simpleTable} ${s.historyTable}`}>
              <caption className="visually-hidden">처리 이력 (최신순)</caption>
              <thead>
                <tr>
                  <th scope="col">시각</th>
                  <th scope="col">처리한 사람</th>
                  <th scope="col">내용</th>
                  <th scope="col">변경 전 → 후</th>
                </tr>
              </thead>
              <tbody>
                {a.history.map((h, i) => (
                  <tr key={`${h.at}-${i}`}>
                    <td className={`num ${s.nowrap}`}>{formatDateTimeLong(h.at)}</td>
                    <td className={s.nowrap}>{h.actorName}</td>
                    <th scope="row" className={s.historyContent}>
                      {h.action}
                    </th>
                    <td className={s.reasonCell}>
                      {h.before || h.after ? (
                        <>
                          {h.before && (
                            <>
                              {h.before}
                              {' → '}
                            </>
                          )}
                          {h.after}
                        </>
                      ) : (
                        <span className={s.dash}>-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableBox>
        )}
      </Panel>

      <div className={s.dangerRow}>
        <Button variant="danger" disabledReason={a.registered ? '합격자 사용자 등록까지 끝난 지원서는 삭제할 수 없습니다.' : undefined} onClick={() => setDeleteOpen(true)}>
          지원서 삭제
        </Button>
      </div>

      {emailOpen && <EmailDialog a={a} open={emailOpen} onClose={() => setEmailOpen(false)} />}
      {deleteOpen && <DeleteDialog a={a} to={back.to} onClose={() => setDeleteOpen(false)} />}
    </>
  )
}

/** 지원서 삭제 (API-RCT-033): 사유 필수. 목록 · 결과 집계에서 빠지고 이력에 남는다. 합격자 등록까지 끝났으면 409 */
function DeleteDialog({ a, to, onClose }: { a: ApplicationDetail; to: string; onClose: () => void }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const navigate = useNavigate()
  const [reason, setReason] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const run = useAction(() => repos.recruit.deleteApplication(a.aid, reason))

  const submit = async () => {
    if (!reason.trim()) return setFieldError('삭제 사유를 입력해 주세요.')
    setFieldError(undefined)
    try {
      await run.run()
      toast.success(`${a.applicant.name}의 지원서를 삭제했습니다.`)
      navigate(to)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`${a.applicant.name}의 지원서를 삭제할까요?`}
      description="지원자 목록과 결과 집계에서 빠집니다. 되돌릴 수 없습니다. 사유와 삭제한 운영진은 이력에 남습니다."
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={run.pending}>
            취소
          </Button>
          <Button type="submit" variant="danger" busy={run.pending}>
            삭제
          </Button>
        </>
      }
    >
      <DialogError message={error} />
      <TextArea label="삭제 사유" required rows={3} value={reason} error={fieldError} placeholder="예: 같은 사람이 두 번 제출함" onChange={(e) => setReason(e.target.value)} />
    </Dialog>
  )
}
