import { useState } from 'react'
import { errorMessage, isAdminRepoError, isEmail, useAdminRepos } from '../data'
import { MAIL_STATUS_LABEL, RESULT_LABEL, SKIP_REASON_LABEL, STAGE_LABEL, stageResultLabel, type ApplicationDetail, type Stage, type StageResult } from '../data/recruit/applications'
import { Dialog, Panel, RadioGroup, TextField, useToast } from '../ui'
import { IconLock } from '../ui/icons'
import { Button, FixedBadge, MailBadge, StageResultBadge } from './badges'
import { useAction } from './hooks'
import { MailFlowDialog } from './MailFlowDialog'
import s from './recruit.module.css'

const PICKS: readonly StageResult[] = ['PENDING', 'PASS', 'FAIL']

/**
 * 전형 결과 (F-RCT-006, API-RCT-019 한 건): 서류 전형 · 면접 전형(서류 합격자만) 결과를 고르고 [저장].
 * 결과 메일 발송에 성공한 전형은 결과가 고정되어 바꿀 수 없다 (해제 없음). 전형 전체가 확정됐으면 목록에서 확정을 해제한 뒤 바꾼다.
 */
export function ResultPanel({ a }: { a: ApplicationDetail }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const [mailStage, setMailStage] = useState<Stage | null>(null)
  const [doc, setDoc] = useState<StageResult>(a.stages.DOCUMENT.result)
  const [int, setInt] = useState<StageResult>(a.stages.INTERVIEW.result)
  // 저장된 결과가 바뀌면(목록에서 일괄 변경 등) 고르던 값도 맞춘다
  const savedKey = `${a.stages.DOCUMENT.result}|${a.stages.INTERVIEW.result}`
  const [seen, setSeen] = useState(savedKey)
  if (seen !== savedKey) {
    setSeen(savedKey)
    setDoc(a.stages.DOCUMENT.result)
    setInt(a.stages.INTERVIEW.result)
  }
  const save = useAction(async () => {
    const out: string[] = []
    for (const [stage, value] of [
      ['DOCUMENT', doc],
      ['INTERVIEW', int],
    ] as const) {
      if (value === a.stages[stage].result) continue
      if (stage === 'INTERVIEW' && doc !== 'PASS') continue
      const r = await repos.recruit.changeResults(a.rid, stage, [{ aid: a.aid, result: value }])
      if (r.skipped.length) throw new Error(`${STAGE_LABEL[stage]}: ${SKIP_REASON_LABEL[r.skipped[0].reason]}라 바꾸지 못했습니다.`)
      out.push(stageResultLabel(stage, value))
    }
    return out
  })

  const interviewOpen = doc === 'PASS' && a.stages.DOCUMENT.result === 'PASS'
  const changed = doc !== a.stages.DOCUMENT.result || (interviewOpen && int !== a.stages.INTERVIEW.result)

  const submit = async () => {
    try {
      const done = await save.run()
      toast.success(`${a.applicant.name}의 결과를 저장했습니다: ${done.join(', ')}.${doc !== 'PASS' && a.stages.DOCUMENT.result === 'PASS' ? ' 면접 결과 · 일정은 비웠습니다.' : ''}`)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const block = (stage: Stage) => {
    const st = a.stages[stage]
    const lock = a.locks[stage]
    const isDoc = stage === 'DOCUMENT'
    const off = st.resultFixed || lock.locked || (!isDoc && !interviewOpen)
    const reason = st.resultFixed
      ? '결과 메일을 보내 결과가 고정되었습니다.'
      : lock.locked
        ? `${STAGE_LABEL[stage]}이 확정되었습니다. 바꾸려면 지원자 목록에서 확정을 해제해 주세요.`
        : !isDoc && !interviewOpen
          ? '면접 전형은 서류 합격자만 정합니다. 서류 합격을 먼저 저장해 주세요.'
          : null
    return (
      <section className={s.stage} aria-labelledby={`stage-${stage}`} data-locked={st.resultFixed || lock.locked || undefined}>
        <div className={s.stageHead}>
          <h3 id={`stage-${stage}`} className={s.stageTitle}>
            {STAGE_LABEL[stage]}
          </h3>
          <StageResultBadge stage={stage} result={st.result} />
          {st.resultFixed && <FixedBadge />}
        </div>
        {reason && (
          <p className={s.lockLine}>
            <IconLock className={s.inlineIcon} />
            {reason}
          </p>
        )}
        <RadioGroup<StageResult>
          legend="결과"
          name={`${stage}-${a.aid}`}
          options={PICKS.map((v) => ({ value: v, label: v === 'PENDING' ? RESULT_LABEL.PENDING : stageResultLabel(stage, v), disabled: off }))}
          value={isDoc ? doc : interviewOpen ? int : null}
          onChange={(v) => (isDoc ? setDoc(v) : setInt(v))}
        />
        <p className={`${s.inline} ${s.sub}`}>
          결과 메일 {st.mailStatus === 'NOT_SENT' ? MAIL_STATUS_LABEL.NOT_SENT : <MailBadge status={st.mailStatus} />}
          {st.mailStatus === 'FAILED' && (
            <Button variant="secondary" size="xs" disabledReason={lock.locked ? undefined : `${STAGE_LABEL[stage]}을 확정해야 보낼 수 있습니다. 지원자 목록에서 확정해 주세요.`} onClick={() => setMailStage(stage)}>
              다시 보내기
            </Button>
          )}
        </p>
      </section>
    )
  }

  return (
    <Panel title="전형 결과" description="결과를 바꾼 운영진 · 시각 · 이전 결과는 처리 이력에 남습니다.">
      <form
        className={s.resultForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {block('DOCUMENT')}
        {block('INTERVIEW')}
        <p className={s.muted}>서류 합격이 아닌 결과로 바꾸면 면접 결과 · 면접 일정도 비웁니다.</p>
        <div className={s.formActions}>
          <Button type="submit" busy={save.pending} disabledReason={save.pending ? undefined : !changed ? '바뀐 결과가 없습니다.' : undefined}>
            결과 저장
          </Button>
        </div>
      </form>
      {mailStage && <MailFlowDialog rid={a.rid} stage={mailStage} targets={[a.aid]} onClose={() => setMailStage(null)} />}
    </Panel>
  )
}

/** 지원자 이메일 수정 (API-RCT-032): 형식 확인, 같은 회차의 다른 지원서 주소면 409. 변경 전 · 후는 이력에 가려서 남는다 */
export function EmailDialog({ a, open, onClose }: { a: ApplicationDetail; open: boolean; onClose: () => void }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const [email, setEmail] = useState(a.applicant.email)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const run = useAction(() => repos.recruit.updateApplicantEmail(a.aid, email))

  const submit = async () => {
    if (!isEmail(email)) return setFieldError('이메일 형식이 올바르지 않습니다. 예: name@example.com')
    if (email.trim().toLowerCase() === a.applicant.email.toLowerCase()) return setFieldError('지금 주소와 같습니다. 새 주소를 입력해 주세요.')
    setFieldError(null)
    try {
      const r = await run.run()
      onClose()
      toast.success(`이메일을 ${r.email}(으)로 고쳤습니다. 이후 결과 메일 · 재발송은 새 주소로 갑니다.`)
    } catch (e) {
      setFieldError(isAdminRepoError(e) && e.fields?.email ? e.fields.email : errorMessage(e))
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title="이메일 수정"
      description="이후 결과 메일 발송 · 재발송에 새 주소를 씁니다. 변경 전 · 후 주소는 가려서 처리 이력에 남습니다."
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={run.pending}>
            취소
          </Button>
          <Button type="submit" busy={run.pending}>
            저장
          </Button>
        </>
      }
    >
      <TextField label="이메일" type="email" required autoComplete="off" value={email} error={fieldError} help={`지금 주소: ${a.applicant.email}`} onChange={(e) => setEmail(e.target.value)} />
    </Dialog>
  )
}
