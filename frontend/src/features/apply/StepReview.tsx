import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { APPLY_CONSENT, APPLY_STEP1, APPLY_STEP3 } from '@/content/apply'
import { Chevron } from '@/features/common/Glyphs'
import type { ApplyDraft, Consents, FormQuestion } from './data/types'
import { APPLICANT_FIELDS, fullUrl, qKey, trackLabel } from './data/rules'
import { Check, ErrorText } from '@/features/form/fields'
import s from './apply.module.css'

/** 답을 읽기 좋은 글로: 여러 개 고르기는 한 줄에 하나, 주소는 https:// 까지 */
function answerText(q: FormQuestion, value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (q.options ?? []).filter((o) => value.includes(o)).join('\n')
  return q.type === 'URL' ? fullUrl(value ?? '') : (value ?? '').trim()
}

function Row({ name, value, long = false, onEdit }: { name: string; value: string; long?: boolean; onEdit: () => void }) {
  return (
    <div className={long ? s.rowLong : s.row}>
      <dt>{name}</dt>
      <dd data-empty={!value || undefined}>
        {value || APPLY_STEP3.empty}
        <button type="button" className={s.edit} onClick={onEdit}>
          <span className="visually-hidden">{name} </span>
          {APPLY_STEP3.edit}
        </button>
      </dd>
    </div>
  )
}

function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className={s.details}>
      <summary>
        {label}
        <Chevron />
      </summary>
      <div className={s.box}>{children}</div>
    </details>
  )
}

/**
 * 동의 둘 (F-RCT-005) + 처리방침 요약과 전문 링크(새 탭, 쓰던 답이 남게, F-COM-005).
 * 둘 다 체크해야 제출되지만, API 에는 privacyConsent 만 보낸다 (AI 채점 동의는 체크박스로만, 2026-11-17 결정).
 */
function ConsentBox({ value, showError, onChange }: { value: Consents; showError: boolean; onChange: (c: Consents) => void }) {
  const c = APPLY_CONSENT
  const all = value.privacy && value.ai
  const error = !showError || all ? '' : !value.privacy && !value.ai ? c.errorBoth : value.privacy ? c.errorAi : c.errorPrivacy
  return (
    <section aria-labelledby="consent-title">
      <h2 id="consent-title" className={s.sub} data-tight="">
        {APPLY_STEP3.consent}
      </h2>
      <Check id="consent-all" big checked={all} onChange={(on) => onChange({ privacy: on, ai: on })}>
        {c.all}
      </Check>
      <hr className={s.hr} />
      <Check id="consent-privacy" checked={value.privacy} error={!!error && !value.privacy} onChange={(on) => onChange({ ...value, privacy: on })}>
        {c.privacy} <span className={s.must}>{c.required}</span>
      </Check>
      <More label={c.privacyMore}>
        <dl className={s.policy}>
          {c.summary.map((x) => (
            <div key={x.k}>
              <dt>{x.k}</dt>
              <dd>{x.v}</dd>
            </div>
          ))}
        </dl>
        <Link className={s.full} to="/privacy" target="_blank" rel="noopener">
          {c.full}
          <span className="visually-hidden"> (새 탭)</span>
        </Link>
      </More>
      <Check id="consent-ai" checked={value.ai} error={!!error && !value.ai} onChange={(on) => onChange({ ...value, ai: on })}>
        {c.ai} <span className={s.must}>{c.required}</span>
      </Check>
      <More label={c.aiMore}>
        <ul className={s.aiList}>
          {c.aiList.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </More>
      <div id="consents-desc" role="alert">
        {error && (
          <p className={s.consentError}>
            <ErrorText>{error}</ErrorText>
          </p>
        )}
      </div>
    </section>
  )
}

/** 3단계: 쓴 내용을 한눈에 보고, 줄마다 '수정'으로 그 칸에 돌아간 뒤, 동의하고 제출한다 */
export function StepReview({ questions, draft, consents, showConsentError, onEdit, onConsents }: { questions: readonly FormQuestion[]; draft: ApplyDraft; consents: Consents; showConsentError: boolean; onEdit: (key: string) => void; onConsents: (c: Consents) => void }) {
  return (
    <>
      <h2 className={s.sub} data-first="">
        {APPLY_STEP3.info}
      </h2>
      <dl className={s.rows}>
        {APPLICANT_FIELDS.map((x) => (
          <Row key={x.key} name={x.label} value={draft.applicant[x.key].trim()} onEdit={() => onEdit(`applicant.${x.key}`)} />
        ))}
        <Row name={APPLY_STEP1.partLabel} value={draft.track ? trackLabel(draft.track) : ''} onEdit={() => onEdit('track')} />
      </dl>
      <h2 className={s.sub}>{APPLY_STEP3.questions}</h2>
      <dl className={s.rows}>
        {questions.map((q, i) => (
          <Row key={q.questionId} long name={`${i + 1}. ${q.title}`} value={answerText(q, draft.answers[q.questionId])} onEdit={() => onEdit(qKey(q.questionId))} />
        ))}
      </dl>
      <ConsentBox value={consents} showError={showConsentError} onChange={onConsents} />
    </>
  )
}
