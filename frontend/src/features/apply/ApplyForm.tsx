import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { CHAPTER } from '@/content'
import { APPLY_BUTTONS, APPLY_DIALOG, APPLY_ERRORS, APPLY_IN_APP, APPLY_STEP1, APPLY_STEP2, APPLY_STEP3, APPLY_TOP } from '@/content/apply'
import { Dialog } from '@/features/common/Dialog'
import { fill } from '@/features/home/homeData'
import { isInAppBrowser, openOutsideHref } from '@/lib/inApp'
import { applyKeys, useApplyRepo, useSubmitApplication } from './data/applyRepo'
import { applyErrorText } from './data/errorText'
import { ApplyError } from './data/repository'
import { APPLICANT_FIELDS, clearDraft, emptyDraft, endText, isStudentId, overBy, presetTrack, qKey, stepOfError, stepProblems, stepProgress, toRequest, validateDraft, visibleQuestions } from './data/rules'
import type { ApplicationForm, ApplicationResult, ApplyStep, Consents, CurrentRecruitment } from './data/types'
import { ErrorText } from '@/features/form/fields'
import { StepBasic } from './StepBasic'
import { StepQuestions } from './StepQuestions'
import { StepReview } from './StepReview'
import { useApplyDraft, type SaveState } from './useApplyDraft'
import { useLeaveGuard } from '@/features/form/useLeaveGuard'
import s from './apply.module.css'

const NO_CONSENT: Consents = { privacy: false, ai: false }
const TITLE_ID = 'apply-title'
const PROBLEMS_ID = 'apply-problems'
/** 중복 확인이 이보다 늦으면 기다리지 않는다 (제출할 때 서버가 다시 막는다) */
const CHECK_WAIT_MS = 3000

/** 위쪽: 지원서 이름과 마감, 세 칸 막대, 지금 단계와 저장 상태 */
function Progress({ step, cohort, end, saved }: { step: ApplyStep; cohort: number; end: string; saved: SaveState }) {
  const stepName = APPLY_TOP.steps[step - 1]
  const stepText = fill(APPLY_TOP.stepOf, { n: step })
  const close = end && fill(APPLY_TOP.close, { end })
  return (
    <div className={s.progress}>
      <p className={s.name}>{fill(APPLY_TOP.name, { gen: cohort })}</p>
      <div className={s.bar} role="progressbar" aria-label="지원서 단계" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step} aria-valuetext={`${stepText}, ${stepName}`}>
        {([1, 2, 3] as const).map((n) => (
          <span key={n} data-state={n < step ? 'done' : n === step ? 'now' : undefined} />
        ))}
      </div>
      <p className={s.now}>
        <b>{stepText}</b> {stepName}
      </p>
      {close && <p className={s.close}>{close}</p>}
      <p className={s.saved} data-failed={saved === 'failed' || undefined}>
        {saved === 'failed' ? APPLY_TOP.saveFailed : saved ? fill(APPLY_TOP.saved, saved) : APPLY_TOP.saveAuto}
        {step === 1 && saved !== 'failed' && <span> {APPLY_TOP.oneDevice}</span>}
      </p>
    </div>
  )
}

/** 카카오톡 · 인스타그램 같은 앱 안에서 열었을 때: 이어서 쓸 수 없다는 것과, 브라우저로 여는 버튼 */
function InAppNotice() {
  const [note, setNote] = useState('')
  const url = window.location.href
  const href = openOutsideHref(navigator.userAgent, url)
  const copy = () => navigator.clipboard.writeText(url).then(() => setNote(APPLY_IN_APP.copied), () => setNote(APPLY_IN_APP.copyFailed))
  return (
    <div className={s.soft}>
      <div>
        <b>{APPLY_IN_APP.title}</b>
        <p>{APPLY_IN_APP.body}</p>
      </div>
      {href ? (
        <a className="btn-plain" href={href} onClick={() => setNote(APPLY_IN_APP.opened)}>
          {APPLY_IN_APP.open}
        </a>
      ) : (
        <button type="button" className="btn-plain" onClick={() => void copy()}>
          {APPLY_IN_APP.copy}
        </button>
      )}
      <p className={s.softNote} role="status">
        {note}
      </p>
    </div>
  )
}

/**
 * 지원서 세 단계: 1 기본 정보와 파트 → 2 질문 → 3 확인 · 동의 · 제출.
 * - 다음으로 넘어갈 때 그 단계만 검사한다. 틀린 칸이 있으면 위에 목록을 보이고 첫 칸으로 간다. 고치면 오류가 바로 사라진다
 * - 3단계에서 '수정'을 누르면 그 칸으로 가고, 그 단계의 버튼은 '확인 화면으로 돌아가기'가 된다
 * - 쓰던 답은 이 브라우저에 저장한다 (useApplyDraft). 다시 들어오면 쓰던 단계부터 열고 '지난번에 작성한 내용'임을 알린다
 */
export function ApplyForm({ current, form, onDone, onClosed }: { current: CurrentRecruitment; form: ApplicationForm; onDone: (r: ApplicationResult, email: string, track: string) => void; onClosed: () => void }) {
  const [params] = useSearchParams()
  const repo = useApplyRepo()
  const queryClient = useQueryClient()
  const submit = useSubmitApplication(form.rid)
  const { tracks } = current
  const { draft, setDraft, step, setStep, saved, save, reset, resumed } = useApplyDraft(form.rid, () => ({ ...emptyDraft(), track: presetTrack(tracks, params.get('part')) }))
  const [consents, setConsents] = useState<Consents>(NO_CONSENT)
  const [tried, setTried] = useState<Partial<Record<ApplyStep, boolean>>>({})
  /** 벗어난 주소 칸: 다음을 누르기 전에도 형식을 알려 준다 */
  const [left, setLeft] = useState<Partial<Record<string, boolean>>>({})
  const [fixing, setFixing] = useState(false)
  const [showResumed, setShowResumed] = useState(resumed)
  const [wiping, setWiping] = useState(false)
  const [failed, setFailed] = useState('')
  const [checking, setChecking] = useState(false)
  const [takenId, setTakenId] = useState('')
  const checked = useRef<{ id: string; result: Promise<boolean> } | null>(null)
  const sent = useRef(false)
  const [inApp] = useState(() => isInAppBrowser(navigator.userAgent))

  const errors = useMemo(() => {
    const found = validateDraft(form, tracks, draft, consents)
    if (takenId && takenId === draft.applicant.studentId) found['applicant.studentId'] = fill(APPLY_ERRORS.duplicatedId, { mail: CHAPTER.email })
    return found
  }, [form, tracks, draft, consents, takenId])
  const questions = visibleQuestions(form, draft.track)
  const errorOf = (key: string): string | null => {
    const q = questions.find((x) => qKey(x.questionId) === key)
    const early = key === 'applicant.studentId' ? takenId === draft.applicant.studentId && !!takenId : left[key] || (!!q && overBy(q, draft.answers[q.questionId]) > 0)
    return tried[stepOfError(key)] || early ? (errors[key] ?? null) : null
  }
  const problems = tried[step] && step < 3 ? stepProblems(errors, step) : []

  const dirty = Object.values(draft.applicant).some((v) => v.trim()) || Object.keys(draft.answers).length > 0
  const leave = useLeaveGuard(dirty && !submit.isPending, sent, { onAsk: () => save() })

  // 상태를 바꾼 뒤 초점을 옮긴다. 제목이면 맨 위로, 오류 칸이면 위 목록과 칸이 함께 보이게
  const focusNext = useRef<string | null>(null)
  useEffect(() => {
    const id = focusNext.current
    if (!id) return
    focusNext.current = null
    const el = document.getElementById(id)
    if (!el) return
    el.focus({ preventScroll: true })
    if (id === TITLE_ID) {
      // 새 Chrome 은 scrollTo 가 Promise 를 돌려준다: effect 에서 그대로 return 하지 않는다
      window.scrollTo({ top: 0, behavior: 'instant' })
      return
    }
    const list = document.getElementById(PROBLEMS_ID)
    const gap = list ? el.getBoundingClientRect().bottom - list.getBoundingClientRect().top : Infinity
    if (list && gap > 0 && gap < window.innerHeight - 140) list.scrollIntoView({ block: 'start', behavior: 'instant' })
    else el.scrollIntoView({ block: 'center', behavior: 'instant' })
  })
  /** 오류 목록 · 수정 버튼이 가리키는 칸의 id */
  const targetOf = (key: string) => (key === 'consents' ? (consents.privacy ? 'consent-ai' : 'consent-privacy') : key)
  const go = (next: ApplyStep, focus: string, fix = false) => {
    focusNext.current = focus
    setStep(next)
    setFixing(fix)
    setShowResumed(false)
    setFailed('')
    save({ step: next })
  }

  // RCT-003: 학번 10자리를 다 적으면 중복 지원을 미리 확인한다 (같은 학번은 한 번만)
  const checkStudentId = (): Promise<boolean> => {
    const id = draft.applicant.studentId.trim()
    if (!isStudentId(id)) return Promise.resolve(false)
    if (checked.current?.id !== id) {
      const result = repo.checkDuplicate(form.rid, id).then(
        (r) => {
          if (r.duplicated) setTakenId(id)
          return r.duplicated
        },
        () => {
          checked.current = null // 확인하지 못하면 제출할 때 서버가 다시 막는다
          return false
        },
      )
      checked.current = { id, result }
    }
    return checked.current?.result ?? Promise.resolve(false)
  }

  const showProblems = (keys: string[]) => {
    focusNext.current = targetOf(keys[0])
    setTried((t) => ({ ...t, [step]: true }))
    save()
  }

  const next = async () => {
    setFailed('')
    const keys = stepProblems(errors, step)
    if (keys.length > 0) return showProblems(keys)
    if (step === 1) {
      setChecking(true)
      const late = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), CHECK_WAIT_MS))
      const taken = await Promise.race([checkStudentId(), late])
      setChecking(false)
      if (taken) return showProblems(['applicant.studentId'])
    }
    if (step < 3) return go(fixing ? 3 : ((step + 1) as ApplyStep), TITLE_ID)
    // 제출 직전: 앞 단계에 빠진 것이 있으면(문항이 바뀌었거나 파트를 바꿨을 때) 그 칸으로
    const early = ([1, 2] as const).find((n) => stepProblems(errors, n).length > 0)
    if (early) {
      setTried((t) => ({ ...t, [early]: true }))
      return go(early, targetOf(stepProblems(errors, early)[0]), true)
    }
    send()
  }

  const send = () => {
    const req = toRequest(form, draft, consents)
    submit.mutate(req, {
      onSuccess: (r) => {
        sent.current = true
        clearDraft(form.rid)
        onDone(r, req.applicant.email, req.track)
        window.scrollTo({ top: 0, behavior: 'instant' })
      },
      onError: (e) => {
        if (e instanceof ApplyError && e.code === 'RECRUITMENT_CLOSED') {
          sent.current = true // 더 물을 것이 없다
          return onClosed()
        }
        setFailed(applyErrorText(e, CHAPTER.email))
        // 질문이 바뀌었으면 새 문항을 받아 온다 (쓴 답은 남는다)
        if (e instanceof ApplyError && e.code === 'FORM_CHANGED') void queryClient.invalidateQueries({ queryKey: applyKeys.all })
      },
    })
  }

  const count = step < 3 ? stepProgress(form, tracks, draft, step as 1 | 2) : null
  const labelOf = (key: string) => {
    if (key === 'track') return APPLY_STEP1.partLabel
    const field = APPLICANT_FIELDS.find((x) => `applicant.${x.key}` === key)
    return field ? field.label : fill(APPLY_STEP2.problem, { n: questions.findIndex((q) => qKey(q.questionId) === key) + 1 })
  }
  const head = step === 1 ? { title: [APPLY_STEP1.title], lead: APPLY_STEP1.lead } : step === 2 ? { title: [APPLY_STEP2.title], lead: [] } : { title: APPLY_STEP3.title, lead: APPLY_STEP3.lead }
  const button = submit.isPending ? APPLY_BUTTONS.sending : checking ? APPLY_BUTTONS.checking : step === 3 ? (failed ? APPLY_BUTTONS.retry : APPLY_BUTTONS.submit) : fixing ? APPLY_BUTTONS.backToReview : step === 1 ? APPLY_BUTTONS.toQuestions : APPLY_BUTTONS.toReview
  const guide = params.get('preview') === 'open' ? '/recruits?preview=open' : '/recruits'

  return (
    <>
      <form
        className={s.page}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (!submit.isPending && !checking) void next()
        }}
      >
        <Progress step={step} cohort={current.cohort} end={endText(current.applyEndAt)} saved={saved} />
        {showResumed && (
          <div className={s.soft}>
            <b>{APPLY_TOP.resumed}</b>
            <button type="button" className="btn-plain" onClick={() => setWiping(true)}>
              {APPLY_TOP.wipe}
            </button>
          </div>
        )}
        {inApp && step === 1 && !showResumed && <InAppNotice />}
        <div role="alert">
          {problems.length > 0 && (
            <div id={PROBLEMS_ID} className={s.problems}>
              <ErrorText>{fill(APPLY_TOP.problems, { n: problems.length })}</ErrorText>
              <ul>
                {problems.map((key) => (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById(targetOf(key))
                        el?.focus({ preventScroll: true })
                        el?.scrollIntoView({ block: 'center' })
                      }}
                    >
                      {labelOf(key)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <header className={s.head}>
          <h1 id={TITLE_ID} tabIndex={-1} className={s.title}>
            {head.title.map((line) => (
              <span key={line}>{line} </span>
            ))}
          </h1>
          {head.lead.length > 0 && (
            <p className={s.lead}>
              {head.lead.map((line) => (
                <span key={line}>{line} </span>
              ))}
            </p>
          )}
          {/* 운영진이 모집 회차에 적은 안내문 (P-ARC-11). 줄바꿈만 살린다 */}
          {step === 1 && !!current.noticeMarkdown?.trim() && <p className={s.notice}>{current.noticeMarkdown.trim()}</p>}
        </header>

        {step === 1 && (
          <StepBasic
            draft={draft}
            tracks={tracks}
            errorOf={errorOf}
            onApplicant={(key, v) => setDraft((d) => ({ ...d, applicant: { ...d.applicant, [key]: v } }))}
            onTrack={(track) => setDraft((d) => ({ ...d, track }))}
            onStudentIdBlur={() => void checkStudentId()}
          />
        )}
        {step === 2 && <StepQuestions questions={questions} draft={draft} errorOf={errorOf} onAnswer={(id, v) => setDraft((d) => ({ ...d, answers: { ...d.answers, [id]: v } }))} onLeave={(key) => setLeft((l) => ({ ...l, [key]: true }))} />}
        {step === 3 && <StepReview questions={questions} draft={draft} consents={consents} showConsentError={!!tried[3]} onConsents={setConsents} onEdit={(key) => go(stepOfError(key), key, true)} />}

        <div className={s.end}>
          {count ? (
            <p className={s.count}>{fill(count.done === count.total ? APPLY_BUTTONS.progressAll : APPLY_BUTTONS.progress, count)}</p>
          ) : (
            <div className={s.note}>
              <b>{APPLY_STEP3.noteTitle}</b>
              {APPLY_STEP3.note.map((line) => (
                <p key={line}>{fill(line, { email: draft.applicant.email.trim() })}</p>
              ))}
            </div>
          )}
          <div role="alert">{failed && <ErrorText>{failed}</ErrorText>}</div>
          <div className={s.buttons}>
            {step === 1 && !fixing && (
              <Link className="btn-plain" to={guide}>
                {APPLY_BUTTONS.toGuide}
              </Link>
            )}
            {step === 2 && !fixing && (
              <button type="button" className="btn-plain" onClick={() => go(1, TITLE_ID)}>
                {APPLY_BUTTONS.toInfo}
              </button>
            )}
            {step === 3 && (
              <button type="button" className="btn-plain" disabled={submit.isPending} onClick={() => go(2, TITLE_ID)}>
                {APPLY_BUTTONS.backToQuestions}
              </button>
            )}
            <button type="submit" className="btn-primary" aria-disabled={submit.isPending || checking || undefined}>
              {button}
            </button>
          </div>
        </div>
      </form>

      <Dialog open={leave.asking} onClose={leave.stay} title={APPLY_DIALOG.leave.title} body={saved === 'failed' ? APPLY_DIALOG.leave.unsaved : APPLY_DIALOG.leave.body}>
        <button type="button" className="btn-plain" onClick={leave.go}>
          {APPLY_DIALOG.leave.ok}
        </button>
        <button type="button" className="btn-primary" data-autofocus="" onClick={leave.stay}>
          {APPLY_DIALOG.leave.stay}
        </button>
      </Dialog>
      <Dialog open={wiping} onClose={() => setWiping(false)} title={APPLY_DIALOG.wipe.title} body={APPLY_DIALOG.wipe.body}>
        <button type="button" className="btn-plain" data-autofocus="" onClick={() => setWiping(false)}>
          {APPLY_DIALOG.wipe.stay}
        </button>
        <button
          type="button"
          className="btn-primary btn-danger"
          onClick={() => {
            clearDraft(form.rid)
            reset(emptyDraft())
            setConsents(NO_CONSENT)
            setTried({})
            setLeft({})
            setFixing(false)
            setShowResumed(false)
            setWiping(false)
            focusNext.current = TITLE_ID
          }}
        >
          {APPLY_DIALOG.wipe.ok}
        </button>
      </Dialog>
    </>
  )
}
