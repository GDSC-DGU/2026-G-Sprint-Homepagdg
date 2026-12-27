import { useRef, useState } from 'react'
import { APPLY_STEP1, APPLY_STEP2, APPLY_STEP3, APPLY_TOP } from '@/content/apply'
import { emptyDraft, stepOfError, trackLabel, visibleQuestions } from '@/features/apply/data/rules'
import type { ApplyDraft, ApplyStep, Consents } from '@/features/apply/data/types'
import { StepBasic } from '@/features/apply/StepBasic'
import { StepQuestions } from '@/features/apply/StepQuestions'
import { StepReview } from '@/features/apply/StepReview'
import { pickableTracks, type Recruitment, type RoundQuestion } from '../data/recruit/rounds'
import { Button, Dialog, InlineSelect, Tabs } from '../ui'
import s from './setup.module.css'

const HEAD: Record<ApplyStep, { title: string; lead: readonly string[] }> = {
  1: APPLY_STEP1,
  2: { title: APPLY_STEP2.title, lead: [] },
  3: { title: APPLY_STEP3.title.join(' '), lead: APPLY_STEP3.lead },
}
const noError = () => null

/**
 * 지원서 미리보기 (P-ARC-10, F-RCT-002): 지금 화면의 질문을 지원서 작성 화면의 부품 그대로 보여 준다 (features/apply 의 세 단계).
 * 입력해 볼 수 있지만 저장하거나 보내지 않는다. 파트를 고르면 그 파트에 보이는 질문만 남는다.
 */
export function FormPreviewDialog({ onClose, round, questions }: { onClose: () => void; round: Recruitment; questions: readonly RoundQuestion[] }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const [step, setStep] = useState<ApplyStep>(1)
  const [draft, setDraft] = useState<ApplyDraft>(emptyDraft)
  const [consents, setConsents] = useState<Consents>({ privacy: false, ai: false })

  const named = questions.map((q) => (q.title.trim() ? q : { ...q, title: '새 질문' }))
  // 파트를 고르기 전에는 모든 질문
  const shown = draft.track ? visibleQuestions({ questions: named }, draft.track) : named
  const tracks = pickableTracks(round)
  const setTrack = (track: string) => setDraft((d) => ({ ...d, track }))

  const head = HEAD[step]
  const body = (
    <div className={s.preview}>
      <h3 className={s.previewTitle}>{head.title}</h3>
      {head.lead.length > 0 && <p className={s.previewLead}>{head.lead.join(' ')}</p>}
      {step === 1 && round.noticeMarkdown && <p className={s.previewNotice}>{round.noticeMarkdown}</p>}
      <div className={s.previewBody}>
        {step === 1 && <StepBasic draft={draft} tracks={tracks} errorOf={noError} onApplicant={(key, v) => setDraft((d) => ({ ...d, applicant: { ...d.applicant, [key]: v } }))} onTrack={setTrack} onStudentIdBlur={() => {}} />}
        {step === 2 && <StepQuestions questions={shown} draft={draft} errorOf={noError} onAnswer={(id, v) => setDraft((d) => ({ ...d, answers: { ...d.answers, [id]: v } }))} onLeave={() => {}} />}
        {step === 3 && <StepReview questions={shown} draft={draft} consents={consents} showConsentError={false} onEdit={(key) => setStep(stepOfError(key))} onConsents={setConsents} />}
      </div>
    </div>
  )

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="지원서 미리보기"
      description="지원자는 이 3단계 순서로 작성합니다. 입력해 볼 수 있지만 저장하거나 제출하지 않습니다."
      initialFocus={closeRef}
      footer={
        <Button ref={closeRef} variant="secondary" onClick={onClose}>
          닫기
        </Button>
      }
    >
      <Tabs<`${ApplyStep}`>
        label="지원서 단계"
        value={`${step}`}
        onChange={(v) => setStep(Number(v) as ApplyStep)}
        items={APPLY_TOP.steps.map((name, i) => ({ value: `${i + 1}` as `${ApplyStep}`, label: name, panel: body }))}
        end={tracks.length > 1 && <InlineSelect label="파트" width={196} options={[{ value: '', label: '모든 파트' }, ...tracks.map((t) => ({ value: t, label: trackLabel(t) }))]} value={draft.track} onChange={setTrack} />}
      />
    </Dialog>
  )
}
