import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { APPLICANT_FIELDS } from '@/features/apply/data/rules'
import { useAction } from '../boards/useAction'
import { useLeaveGuard } from '../boards/useLeaveGuard'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { koreanTime } from '../data/recruit/progress'
import { QUESTIONS_FULL, QUESTIONS_MAX, normalizeQuestions, pickableTracks, publishBlock, roundState, validateQuestions, type RoundQuestion } from '../data/recruit/rounds'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath, screenById } from '../screens'
import { Button, ButtonLink, EmptyState, PageHeader, SaveBar, StatusBadge, focusFirstInvalid, formatWhen, hasErrors, useConfirm, useToast, type ConfirmText } from '../ui'
import { IconLock, IconPlus } from '../ui/icons'
import { FormPreviewDialog } from './FormPreviewDialog'
import { useAnnouncer } from './useAnnouncer'
import { QuestionRow } from './QuestionRow'
import { RoundFrame, type RoundView } from './RoundFrame'
import { RoundPicker } from './RoundPicker'
import { StepLine } from './RoundSteps'
import { withRid } from './useRound'
import s from './setup.module.css'

const screen = screenById('P-ARC-01')

const snapshot = (qs: readonly RoundQuestion[]) => JSON.stringify(normalizeQuestions(qs))

let seq = 0
const newQuestionId = () => `q-${Date.now().toString(36)}-${++seq}`

/** '이름, 학번, 학과(전공), 이메일, 연락처(선택), 지원 파트' */
const FIXED = [...APPLICANT_FIELDS.map((f) => `${f.label}${f.required ? '' : '(선택)'}`), '지원 파트'].join(', ')

/**
 * 지원서 질문 (P-ARC-01, F-RCT-002, API-RCT-009~011). 위에서 모집 회차를 고른다 (기본 최신 기수).
 * 기본 정보와 동의는 지원서에 늘 있고, 여기서는 그 사이의 질문을 정한다. 질문 한 줄을 누르면 아래로 펼쳐 고친다.
 * 저장할 때마다 새 버전이 되고, 게시한 버전만 지원자에게 보인다. 게시하려면 평가 기준이 저장돼 있어야 한다.
 * 모집 중에 새 버전을 게시하면 작성 중이던 지원자는 바뀐 질문에 다시 답해야 한다 (FORM_CHANGED). 마감한 회차는 보기만 한다.
 */
export function RecruitFormPage() {
  return <RoundFrame screen={screen} empty="지원서 질문은 회차마다 따로 정합니다. 모집 회차를 먼저 만들어 주세요.">{(view) => <FormEditor key={view.round.rid} {...view} />}</RoundFrame>
}

function FormEditor({ round, rounds, select, progress, now, refresh }: RoundView) {
  const { form, criteria } = progress
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const announcer = useAnnouncer()

  const [questions, setQuestions] = useState<RoundQuestion[]>(form.questions)
  const [baseline, setBaseline] = useState(() => snapshot(form.questions))
  const [openId, setOpenId] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState(false)
  const current = snapshot(questions)
  const dirty = baseline !== current

  // 저장본이 바뀌면(저장함 · 다른 운영진이 고침 · 예시 데이터 초기화) 새로 채운다. 고치던 중이면 쓰던 내용은 남긴다
  const [seen, setSeen] = useState(form.questions)
  if (seen !== form.questions) {
    setSeen(form.questions)
    setBaseline(snapshot(form.questions))
    if (!dirty) setQuestions(form.questions)
  }
  useLeaveGuard(dirty, true)

  const rootRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  const focusLater = (selector: string) => requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(selector)?.focus())
  const focusHead = () => requestAnimationFrame(() => headRef.current?.focus({ preventScroll: true }))

  const save = useAction(async (qs: RoundQuestion[]) => {
    const r = await repos.recruit.saveRoundForm(round.rid, qs)
    await refresh()
    return r
  })
  const publish = useAction(async (version: number) => {
    await repos.recruit.publishRoundForm(round.rid, version)
    await refresh()
  })
  const busy = save.pending || publish.pending

  const state = roundState(round, now)
  const readOnly = state === 'CLOSED'
  const tracks = pickableTracks(round)
  /** 게시한 질문과 지금 화면이 같은지. 저장한 직후 새 버전을 받기 전에도 맞게 내용으로 본다 */
  const isPublished = form.status === 'PUBLISHED' && current === snapshot(form.questions)

  // ── 고치기 ──
  const setQuestion = (q: RoundQuestion) => {
    setQuestions((list) => list.map((x) => (x.questionId === q.questionId ? q : x)))
    setErrors((e) => (Object.keys(e).some((k) => k.startsWith(`q.${q.questionId}.`)) ? Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`q.${q.questionId}.`))) : e))
  }
  const move = (index: number, dir: -1 | 1) => {
    const list = [...questions]
    const [q] = list.splice(index, 1)
    list.splice(index + dir, 0, q)
    setQuestions(list)
    announcer.say(`질문 ${index + 1}을 ${index + dir + 1}번째로 옮겼습니다.`)
    focusLater(`[data-move="${q.questionId}:${dir < 0 ? 'up' : 'down'}"]`)
  }
  const add = () => {
    if (questions.length >= QUESTIONS_MAX) return toast.info(QUESTIONS_FULL)
    const q: RoundQuestion = { questionId: newQuestionId(), type: 'LONG_TEXT', title: '', required: true }
    setQuestions([...questions, q])
    setOpenId(q.questionId)
    focusLater(`[data-question-title="${q.questionId}"]`)
  }
  const remove = async (q: RoundQuestion, index: number) => {
    const used = criteria.items.filter((it) => it.questionIds.includes(q.questionId)).map((it) => `'${it.name}'`)
    const ok = await confirm({
      title: '질문을 삭제할까요?',
      body: used.length ? `평가 항목 ${used.join(', ')}에서 사용하는 질문입니다. 삭제하면 평가 기준도 수정해야 게시할 수 있습니다.` : '저장하고 게시하기 전까지는 지원자 화면이 바뀌지 않습니다.',
      items: [q.title.trim() || '새 질문'],
      confirmLabel: '질문 삭제하기',
      tone: 'danger',
    })
    if (!ok) return
    const rest = questions.filter((x) => x.questionId !== q.questionId)
    setQuestions(rest)
    setOpenId(null)
    toast.success('질문을 삭제했습니다.', {
      label: '되돌리기',
      onClick: () => setQuestions((list) => [...list.slice(0, index), q, ...list.slice(index)]),
    })
    const next = rest[index] ?? rest[index - 1]
    if (next) focusLater(`[data-question="${next.questionId}"]`)
    else focusHead()
  }
  const addOption = (q: RoundQuestion) => {
    const options = q.options ?? []
    setQuestion({ ...q, options: [...options, ''] })
    focusLater(`[data-option="${q.questionId}:${options.length}"]`)
  }
  const removeOption = (q: RoundQuestion, index: number) => {
    setQuestion({ ...q, options: (q.options ?? []).filter((_, j) => j !== index) })
    announcer.say(`선택지 ${index + 1}을 삭제했습니다.`)
    focusLater(`[data-option="${q.questionId}:${Math.max(0, index - 1)}"]`)
  }

  // ── 저장 · 게시 ──
  const showErrors = (fields: Record<string, string>) => {
    setErrors(fields)
    if (fields.questions) toast.error(fields.questions)
    // 첫 오류가 있는 질문을 펼친 뒤 그 칸으로
    const bad = questions.find((q) => Object.keys(fields).some((k) => k.startsWith(`q.${q.questionId}.`)))
    if (bad) setOpenId(bad.questionId)
    requestAnimationFrame(() => focusFirstInvalid(rootRef.current))
  }
  const handleError = (e: unknown) => {
    if (isAdminRepoError(e) && e.fields) showErrors(e.fields)
    else toast.error(errorMessage(e))
  }
  /** 저장 (새 버전). 저장한 버전 번호를 돌려준다 */
  const saveVersion = async (): Promise<number> => {
    const { version } = await save.run(normalizeQuestions(questions))
    setBaseline(current)
    return version
  }

  const onSave = async () => {
    const found = validateQuestions(questions, { publish: false })
    if (hasErrors(found)) return showErrors(found)
    setErrors({})
    try {
      await saveVersion()
      if (criteria.version === 0) toast.success('질문을 저장했습니다. 이어서 평가 기준을 정해 주세요.', { label: '평가 기준 정하기', onClick: () => navigate(withRid(adminPath.recruitCriteria, round.rid)) })
      else toast.success('질문을 저장했습니다. 게시해야 지원자에게 표시됩니다.')
      focusHead()
    } catch (e) {
      handleError(e)
    }
  }

  const onPublish = async () => {
    const found = validateQuestions(questions, { publish: true })
    if (hasErrors(found)) return showErrors(found)
    setErrors({})
    const block = publishBlock(criteria, questions)
    if (block) {
      const go = await confirm({ title: '아직 게시할 수 없습니다', body: `${block}${dirty ? ' 이동하기 전에 질문을 먼저 저장해 주세요.' : ''}`, confirmLabel: dirty ? '질문 저장하기' : criteria.version === 0 ? '평가 기준 정하러 가기' : '평가 기준 수정하러 가기' })
      if (go && dirty) await onSave()
      else if (go) navigate(withRid(adminPath.recruitCriteria, round.rid))
      return
    }
    if (!(await confirm(publishConfirm(questions.length, dirty, state, round.applyStartAt)))) return
    try {
      await publish.run(dirty || form.version === 0 ? await saveVersion() : form.version)
      const text = `${round.title} 지원서를 게시했습니다.`
      if (state === 'DRAFT')
        toast.success(`${text} 이제 모집을 예약할 수 있습니다.`, { label: '모집 예약하러 가기', onClick: () => navigate(withRid(adminPath.recruitRounds, round.rid)) })
      else toast.success(text)
      focusHead()
    } catch (e) {
      handleError(e)
    }
  }

  const badge = dirty ? (
    <StatusBadge tone="warning">저장 전</StatusBadge>
  ) : form.version === 0 ? null : isPublished ? (
    <StatusBadge tone="success">게시 완료</StatusBadge>
  ) : (
    <StatusBadge tone="muted">저장 완료, 게시 전</StatusBadge>
  )
  const savedText = form.updatedAt ? `${dirty ? '마지막 저장 ' : ''}${formatWhen(form.updatedAt, now)}${form.updatedBy ? `, ${form.updatedBy}` : ''}` : form.version === 0 ? '아직 저장한 질문이 없습니다.' : ''
  const audience = readOnly
    ? '마감한 회차라 수정할 수 없습니다.'
    : form.publishedVersion === null
      ? form.version > 0 && '게시해야 지원자에게 표시됩니다.'
      : isPublished
        ? state === 'OPEN' && '지원자에게 이 질문이 표시되고 있습니다.'
        : state === 'OPEN'
          ? '지원자에게는 전에 게시한 질문이 표시됩니다.'
          : '모집을 시작하면 전에 게시한 질문이 표시됩니다.'

  return (
    <div ref={rootRef}>
      <PageHeader
        title={screen.title}
        description={screen.summary}
        actions={
          <>
            <Button variant="secondary" aria-haspopup="dialog" onClick={() => setPreview(true)}>
              미리보기
            </Button>
            {!readOnly && !dirty && !isPublished && questions.length > 0 && (
              <Button busy={busy} onClick={() => void onPublish()}>
                지원서 게시하기
              </Button>
            )}
            {!dirty && isPublished && state === 'DRAFT' && <ButtonLink to={withRid(adminPath.recruitRounds, round.rid)}>모집 예약하러 가기</ButtonLink>}
          </>
        }
      />
      <div className={s.roundBar}>
        <RoundPicker rounds={rounds} current={round} onSelect={select} />
        {badge}
        {savedText && <span className={s.soft}>{savedText}</span>}
      </div>
      <StepLine round={round} progress={progress} now={now} />

      <section className={s.card} aria-labelledby="questions-title">
        <div className={s.cardHead}>
          <h2 id="questions-title" ref={headRef} tabIndex={-1}>
            질문 {questions.length}개
          </h2>
          {audience && <p>{audience}</p>}
        </div>
        <p className={s.fixed}>
          <IconLock />
          <span>
            <b>기본 정보</b> {FIXED}. 고정 항목이라 수정할 수 없습니다.
          </span>
        </p>
        {questions.length > 0 ? (
          <ol className={s.items}>
            {questions.map((q, i) => (
              <QuestionRow
                key={q.questionId}
                q={q}
                no={i + 1}
                last={i === questions.length - 1}
                open={openId === q.questionId}
                readOnly={readOnly}
                tracks={tracks}
                errors={{ title: errors[`q.${q.questionId}.title`], description: errors[`q.${q.questionId}.description`], options: errors[`q.${q.questionId}.options`], maxLength: errors[`q.${q.questionId}.maxLength`] }}
                onToggle={() => {
                  setOpenId(openId === q.questionId ? null : q.questionId)
                  if (openId === q.questionId) focusLater(`[data-question="${q.questionId}"]`)
                }}
                onChange={setQuestion}
                onMove={(dir) => move(i, dir)}
                onRemove={() => void remove(q, i)}
                onAddOption={() => addOption(q)}
                onRemoveOption={(index) => removeOption(q, index)}
              />
            ))}
          </ol>
        ) : (
          <div className={s.cardEmpty}>
            <EmptyState title="아직 질문이 없습니다" description="지원자에게 물어볼 질문을 추가해 주세요." action={!readOnly && <Button onClick={add}>첫 질문 추가하기</Button>} />
          </div>
        )}
        {!readOnly && questions.length > 0 && (
          <div className={s.addRow}>
            <Button variant="secondary" onClick={add}>
              <IconPlus />
              질문 추가하기
            </Button>
          </div>
        )}
        <p className={s.fixed}>
          <IconLock />
          <span>
            <b>동의</b> 개인정보 수집 및 이용, AI 채점 활용. 고정 항목입니다.
          </span>
        </p>
      </section>
      {announcer.node}

      {dirty && (
        <SaveBar>
          <Button variant="secondary" busy={save.pending && !publish.pending} disabled={busy} onClick={() => void onSave()}>
            질문 저장하기
          </Button>
          <Button busy={publish.pending} disabled={busy} onClick={() => void onPublish()}>
            지원서 게시하기
          </Button>
        </SaveBar>
      )}
      {preview && <FormPreviewDialog onClose={() => setPreview(false)} round={round} questions={questions} />}
    </div>
  )
}

function publishConfirm(count: number, dirty: boolean, state: ReturnType<typeof roundState>, startAt: string): ConfirmText {
  const next =
    state === 'OPEN'
      ? '작성 중인 지원자는 바뀐 질문에 다시 답해야 합니다. 이미 제출한 지원서는 그대로 유지됩니다.'
      : state === 'RESERVED'
        ? `${koreanTime(startAt)}에 시작하는 모집에 이 질문을 사용합니다.`
        : '게시한 뒤 모집을 예약하면 정한 날짜에 시작됩니다.'
  return { title: '지원서를 게시할까요?', body: `질문 ${count}개가 지원자에게 표시됩니다.${dirty ? ' 저장하지 않은 수정 내용도 함께 저장됩니다.' : ''} ${next}`, confirmLabel: '지원서 게시하기', tone: state === 'OPEN' ? 'danger' : 'default' }
}
