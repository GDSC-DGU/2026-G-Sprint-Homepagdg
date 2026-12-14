import { sampleOnly } from '../sample'
import { useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PRIVACY_PROCESSOR_SUMMARY } from '@/content/privacy'
import { APPLICANT_FIELDS, maxLengthOf, trackLabel, visibleQuestions } from '@/features/apply/data/rules'
import { kstDateTime } from '../data/recruit/rules'
import { isChoice, type Recruitment, type RoundQuestion } from '../data/recruit/rounds'
import { Dialog } from '../ui'
import { Button } from './badges'
import s from './recruit.module.css'

const PLACEHOLDER: Partial<Record<string, string>> = { studentId: '숫자 10자리', email: 'name@example.com', phone: '010-0000-0000' }

function Mark({ required }: { required: boolean }) {
  if (!required) return null
  return (
    <>
      <span className={s.star} aria-hidden="true">
        {' '}
        *
      </span>
      <span className="visually-hidden"> (필수)</span>
    </>
  )
}

/**
 * 지원서 미리보기 (P-ARC-10, F-RCT-002): 작성 중인 질문을 지원서 작성 화면 형태로 보여 준다.
 * 기본 정보 · 지원 파트 · 질문(파트를 고르면 그 파트에 보이는 질문만) · 동의 순서. 입력은 해 볼 수 있지만 어디에도 보내지 않고, [제출]은 막혀 있다.
 */
export function FormPreviewDialog({ open, onClose, round, questions }: { open: boolean; onClose: () => void; round: Recruitment; questions: readonly RoundQuestion[] }) {
  const base = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const privacyRef = useRef<HTMLElement>(null)
  const [track, setTrack] = useState('')
  // 파트를 고르기 전에는 모든 질문 (고르면 그 파트에 보이는 것만)
  const shown = track ? visibleQuestions({ questions: [...questions] }, track) : questions
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="지원서 미리보기"
      description="지원자에게 보이는 지원서 작성 화면입니다. 미리보기에서는 제출할 수 없고, 입력한 값은 어디에도 보내지 않습니다."
      initialFocus={closeRef}
      footer={
        <>
          <Button ref={closeRef} variant="secondary" onClick={onClose}>
            닫기
          </Button>
          <Button disabledReason="미리보기에서는 제출할 수 없습니다.">제출</Button>
        </>
      }
    >
      <div className={s.applyPreview}>
        <p className={s.applyEyebrow}>GDGoC DGU · Recruits</p>
        <h3 className={s.applyTitle}>{round.title}</h3>
        <p className={s.applyPeriod}>
          지원 기간 {kstDateTime(round.applyStartAt)} – {kstDateTime(round.applyEndAt)} (KST)
        </p>
        {round.noticeMarkdown && <p className={s.applyNotice}>{round.noticeMarkdown}</p>}
        <p className={s.applyNote}>
          <span aria-hidden="true">*</span> 표시는 필수 질문입니다.
        </p>
        <form className={s.applyForm} onSubmit={(e) => e.preventDefault()} aria-label="지원서 (미리보기)">
          {APPLICANT_FIELDS.map((f) => (
            <div key={f.key} className={s.applyField}>
              <label htmlFor={`${base}-${f.key}`} className={s.applyLabel}>
                {f.label}
                <Mark required={f.required} />
              </label>
              <input id={`${base}-${f.key}`} className={s.applyInput} type={f.key === 'email' ? 'email' : 'text'} inputMode={f.key === 'studentId' || f.key === 'phone' ? 'numeric' : undefined} placeholder={PLACEHOLDER[f.key]} />
            </div>
          ))}
          <fieldset className={s.applyField}>
            <legend className={s.applyLabel}>
              지원 파트
              <Mark required />
            </legend>
            <div className={s.applyChoices}>
              {round.tracks.map((t) => (
                <label key={t} className={s.applyChoice}>
                  <input type="radio" name={`${base}-track`} value={t} checked={track === t} onChange={() => setTrack(t)} />
                  {trackLabel(t)}
                </label>
              ))}
            </div>
            <p className={s.muted}>파트를 고르면 그 파트에 보이는 질문만 남습니다.</p>
          </fieldset>

          {shown.map((q, i) => {
            const id = `${base}-q${i}`
            const title = q.title.trim() || '(질문 내용 없음)'
            const desc = q.description?.trim() ? <p className={s.muted}>{q.description.trim()}</p> : null
            const only = q.trackOnly?.length ? <p className={s.muted}>{q.trackOnly.map(trackLabel).join(' · ')} 지원자에게만 보입니다.</p> : null
            if (isChoice(q.type)) {
              const opts = (q.options ?? []).filter((o) => o.trim())
              return (
                <fieldset key={q.questionId} className={s.applyField}>
                  <legend className={s.applyLabel}>
                    {title}
                    <Mark required={q.required} />
                  </legend>
                  {desc}
                  {only}
                  <div className={s.applyChoices}>
                    {opts.map((o, j) => (
                      <label key={j} className={s.applyChoice}>
                        <input type={q.type === 'MULTI_CHOICE' ? 'checkbox' : 'radio'} name={id} value={o} />
                        {o}
                      </label>
                    ))}
                    {opts.length === 0 && <p className={s.muted}>(선택지 없음)</p>}
                  </div>
                </fieldset>
              )
            }
            return (
              <div key={q.questionId} className={s.applyField}>
                <label htmlFor={id} className={s.applyLabel}>
                  {title}
                  <Mark required={q.required} />
                </label>
                {desc}
                {only}
                {q.type === 'LONG_TEXT' ? (
                  <textarea id={id} className={s.applyInput} rows={4} maxLength={maxLengthOf(q)} />
                ) : (
                  <input id={id} className={s.applyInput} type={q.type === 'URL' ? 'url' : 'text'} inputMode={q.type === 'URL' ? 'url' : undefined} placeholder={q.type === 'URL' ? 'https://' : undefined} maxLength={maxLengthOf(q)} />
                )}
                <p className={s.muted}>최대 {maxLengthOf(q)}자</p>
              </div>
            )
          })}

          <fieldset className={s.consents}>
            <legend className={s.applyLabel}>동의 (모두 필수)</legend>
            <div className={s.consentRow}>
              <label className={s.applyChoice}>
                <input type="checkbox" />
                개인정보 수집 · 이용에 동의합니다 (필수)
              </label>
              <Button variant="ghost" size="xs" onClick={() => privacyRef.current?.focus()}>
                내용 보기
              </Button>
            </div>
            <div className={s.consentRow}>
              <label className={s.applyChoice}>
                <input type="checkbox" />
                AI 자동 채점 활용에 동의합니다 (필수)
              </label>
            </div>
            <details className={s.aiNotice}>
              <summary>AI 자동 채점 안내 보기</summary>
              <p>제출한 지원서는 AI를 활용한 자동 채점 서비스에 사용됩니다.</p>
              <ul>
                <li>AI에는 평가 항목에 해당하는 응답만 보냅니다. 이름 · 학번 · 학과 · 이메일 · 연락처는 보내지 않습니다.</li>
                <li>AI(Google Gemini)에 보낸 응답은 Google의 AI 학습이나 서비스 개선에 쓰이지 않습니다.</li>
                <li>점수는 운영진이 검토할 때 참고하는 점수이며, 합격 여부는 운영진이 결정합니다.</li>
                <li>지원서는 제출일로부터 1년 뒤 삭제됩니다.</li>
              </ul>
            </details>
          </fieldset>

          <section ref={privacyRef} tabIndex={-1} className={s.privacy} aria-labelledby={`${base}-privacy`}>
            <h4 id={`${base}-privacy`} className={s.privacyTitle}>
              개인정보 처리방침 (요약{sampleOnly(' · 예시')})
            </h4>
            <dl className={s.privacyList}>
              <dt>수집 항목</dt>
              <dd>이름 · 학번 · 학과 · 이메일 · 연락처(선택) · 지원 파트 · 응답</dd>
              <dt>학번 관리</dt>
              <dd>본인 확인과 합격 후 회원 계정 생성에만 씁니다. AI 채점에 보내지 않고, 운영진 화면 목록에서는 가운데를 가려(예: 2026****42) 보여 줍니다.</dd>
              <dt>이용 목적</dt>
              <dd>지원자 선발 · 결과 안내</dd>
              <dt>보유 기간</dt>
              <dd>제출일로부터 1년 (지나면 삭제)</dd>
              <dt>처리 위탁</dt>
              <dd>{PRIVACY_PROCESSOR_SUMMARY} · 미국으로 이전</dd>
            </dl>
            <p>
              <Link className="link-text" to="/privacy" target="_blank" rel="noopener">
                개인정보 처리방침 전문 보기<span className="visually-hidden"> (새 탭)</span>
              </Link>
            </p>
          </section>
        </form>
      </div>
    </Dialog>
  )
}
