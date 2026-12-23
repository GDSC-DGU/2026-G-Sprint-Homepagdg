import { sampleOnly } from '../sample'
import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { APPLICANT_FIELDS, trackLabel } from '@/features/apply/data/rules'
import { adminKeys, errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import { kstDateTime } from '../data/recruit/rules'
import { APPLY_STATE_LABEL, isChoice, normalizeQuestions, publishBlock, QUESTIONS_MAX, validateQuestions, type Recruitment, type RoundCriteria, type RoundForm, type RoundQuestion } from '../data/recruit/rounds'
import { adminPath } from '../screens'
import { EmptyState, PageHeader, Panel, StatusBadge, deleteConfirm, focusFirstInvalid, formatDateTimeLong, useConfirm, useToast } from '../ui'
import { IconLock } from '../ui/icons'
import { FormPreviewDialog } from './FormPreviewDialog'
import { QuestionCard } from './QuestionCard'
import { Button, FormTabs } from './badges'
import { useAction, useAnnouncer, useLeaveGuard } from './hooks'
import { RoundPicker } from './RoundPicker'
import { useRound, withRid } from './useRound'
import s from './recruit.module.css'

const snapshot = (qs: readonly RoundQuestion[]) => JSON.stringify(normalizeQuestions(qs))

let seq = 0
const newQuestionId = () => `q-${Date.now().toString(36)}-${++seq}`

/**
 * 지원폼 작성 (P-ARC-01, F-RCT-002, API-RCT-009~011). 위에서 모집 회차를 고른다 (기본 최신 기수).
 * 기본 정보(이름 · 학번 · 학과 · 이메일 · 연락처) · 지원 파트 · 개인정보 동의는 지원서에 늘 있고, 여기서는 그 뒤의 질문을 정한다.
 * [저장]할 때마다 새 버전이 되고, [게시]한 버전만 지원자에게 보인다. 모집 중에 새 버전을 게시하면 작성 중이던 지원자는 새 질문으로 다시 써야 한다
 * (FORM_CHANGED, 2026-12-14 결정: 질문 잠금 없이 게시할 때 알린다). 게시하려면 평가 기준이 저장돼 있어야 한다.
 */
export function RecruitFormPage() {
  const repos = useAdminRepos()
  const round = useRound()
  const rid = round.rid
  const form = useQuery({ queryKey: adminKeys.section('recruit', 'round-form', rid), queryFn: () => repos.recruit.getRoundForm(rid!), enabled: !!rid })
  const criteria = useQuery({ queryKey: adminKeys.section('recruit', 'round-criteria', rid), queryFn: () => repos.recruit.getRoundCriteria(rid!), enabled: !!rid })
  const header = <PageHeader title="지원폼 작성" description="회차마다 지원서 질문을 정합니다. 저장할 때마다 새 버전이 되고, 게시한 버전만 지원자에게 보입니다." />

  if (round.list.isError) {
    return (
      <>
        {header}
        <EmptyState title="모집 회차를 불러오지 못했습니다." description={errorMessage(round.list.error)} action={<Button onClick={() => void round.list.refetch()}>다시 불러오기</Button>} />
      </>
    )
  }
  if (round.list.data && !round.current) {
    return (
      <>
        {header}
        <EmptyState
          title="모집 회차가 없습니다."
          description="지원폼은 회차마다 따로 있습니다. 먼저 모집 회차를 만들어 주세요."
          action={
            <Link className="btn-primary" to={adminPath.recruitRounds}>
              모집 회차로 가기
            </Link>
          }
        />
      </>
    )
  }
  if (!round.current || !form.data || !criteria.data) {
    return (
      <>
        {header}
        <FormTabs rid={rid} />
        {form.isError || criteria.isError ? (
          <EmptyState title="지원폼을 불러오지 못했습니다." description={errorMessage(form.error ?? criteria.error)} action={<Button onClick={() => void (form.refetch(), criteria.refetch())}>다시 불러오기</Button>} />
        ) : (
          <p className={s.loading} role="status">
            지원폼을 불러오는 중입니다…
          </p>
        )}
      </>
    )
  }
  // 회차 · 버전이 바뀌면 편집 칸을 새로 (같은 버전 안에서만 쓰던 내용을 남긴다)
  return <FormEditor key={`${round.current.rid}:${form.data.version}`} round={round.current} rounds={round.rounds} onSelect={round.select} form={form.data} criteria={criteria.data} />
}

function FormEditor({ round, rounds, onSelect, form, criteria }: { round: Recruitment; rounds: readonly Recruitment[]; onSelect: (rid: string) => void; form: RoundForm; criteria: RoundCriteria }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const [questions, setQuestions] = useState<RoundQuestion[]>(() => structuredClone(form.questions))
  const [baseline, setBaseline] = useState(() => snapshot(form.questions))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const announcer = useAnnouncer()

  const dirty = baseline !== snapshot(questions)
  useLeaveGuard(dirty)

  const save = useAction((qs: RoundQuestion[]) => repos.recruit.saveRoundForm(round.rid, qs))
  const publish = useAction((version: number) => repos.recruit.publishRoundForm(round.rid, version))

  const setQuestion = (q: RoundQuestion) => setQuestions((list) => list.map((x) => (x.questionId === q.questionId ? q : x)))
  const clearError = (prefix: string) =>
    setErrors((e) => {
      const keys = Object.keys(e).filter((k) => k.startsWith(prefix))
      if (!keys.length) return e
      const next = { ...e }
      for (const k of keys) delete next[k]
      return next
    })
  const focusLater = (selector: string) => requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(selector)?.focus())

  const move = (q: RoundQuestion, dir: -1 | 1) => {
    const i = questions.findIndex((x) => x.questionId === q.questionId)
    const j = i + dir
    if (j < 0 || j >= questions.length) return
    const list = [...questions]
    ;[list[i], list[j]] = [list[j], list[i]]
    setQuestions(list)
    announcer.say(`질문 ${i + 1}을 ${j + 1}번째로 옮겼습니다.`)
    focusLater(`[data-move="${q.questionId}:${dir < 0 ? 'up' : 'down'}"]`)
  }
  const add = () => {
    const q: RoundQuestion = { questionId: newQuestionId(), type: 'LONG_TEXT', title: '', required: true }
    setQuestions([...questions, q])
    clearError('questions')
    announcer.say(`질문 ${questions.length + 1}을 추가했습니다.`)
    focusLater(`[data-question-title="${q.questionId}"]`)
  }
  const remove = async (q: RoundQuestion) => {
    const i = questions.findIndex((x) => x.questionId === q.questionId)
    const used = criteria.items.filter((it) => it.questionIds.includes(q.questionId)).map((it) => it.name)
    const body = [q.title.trim() ? `'${q.title.trim()}' 질문을 지웁니다.` : '', used.length ? `평가 항목 ${used.map((n) => `'${n}'`).join(', ')}이(가) 이 질문을 고르고 있어, 평가 기준도 고쳐야 게시할 수 있습니다.` : '', '저장하기 전에는 반영되지 않습니다.']
      .filter(Boolean)
      .join(' ')
    if (!(await confirm(deleteConfirm('질문', 1, body)))) return
    const rest = questions.filter((x) => x.questionId !== q.questionId)
    setQuestions(rest)
    announcer.say(`질문 ${i + 1}을 삭제했습니다.`)
    const next = rest[i] ?? rest[i - 1]
    if (next) focusLater(`[data-question-title="${next.questionId}"]`)
    else requestAnimationFrame(() => addRef.current?.focus())
  }
  const addOption = (q: RoundQuestion) => {
    const options = q.options ?? []
    setQuestion({ ...q, options: [...options, ''] })
    focusLater(`[data-option="${q.questionId}:${options.length}"]`)
  }
  const removeOption = (q: RoundQuestion, index: number) => {
    setQuestion({ ...q, options: (q.options ?? []).filter((_, j) => j !== index) })
    announcer.say(`선택지 ${index + 1}을 삭제했습니다.`)
    focusLater(index > 0 ? `[data-option="${q.questionId}:${index - 1}"]` : `[data-add-option="${q.questionId}"]`)
  }

  const showErrors = (fields: Record<string, string>) => {
    setErrors(fields)
    requestAnimationFrame(() => focusFirstInvalid(rootRef.current))
    if (fields.questions) toast.error(fields.questions)
  }
  const handleError = (e: unknown) => {
    if (isAdminRepoError(e) && e.fields) showErrors(e.fields)
    else toast.error(errorMessage(e))
  }

  /** 저장 (새 버전). 저장한 버전 번호를 돌려준다 */
  const saveVersion = async (): Promise<number | null> => {
    const fields = validateQuestions(questions, { publish: false })
    if (Object.keys(fields).length) {
      showErrors(fields)
      return null
    }
    setErrors({})
    const r = await save.run(normalizeQuestions(questions))
    setBaseline(snapshot(questions))
    return r.version
  }

  const onSave = async () => {
    try {
      const version = await saveVersion()
      if (version !== null) toast.success(`지원폼 v${version}을 저장했습니다. 게시하기 전에는 지원자에게 보이지 않습니다.`)
    } catch (e) {
      handleError(e)
    }
  }

  const onPublish = async () => {
    const fields = validateQuestions(questions, { publish: true })
    if (Object.keys(fields).length) return showErrors(fields)
    const block = publishBlock(criteria, questions)
    if (block) return toast.error(block)
    const open = round.applyState === 'OPEN'
    const ok = await confirm({
      title: dirty ? '저장하고 게시할까요?' : `지원폼 v${form.version}을 게시할까요?`,
      body: open
        ? `지금 모집 중입니다. 게시하면 바로 이 질문으로 바뀌고, 작성 중이던 지원자는 새 질문으로 다시 써야 제출할 수 있습니다. 이미 낸 지원서는 그대로입니다.${sampleOnly(' 예시 화면이라 실제 홈페이지는 바뀌지 않습니다.')}`
        : `게시한 버전이 지원자에게 보입니다.${round.status === 'DRAFT' ? ' 모집을 열려면 [모집 회차]에서 게시 예약까지 해 주세요.' : ''}${sampleOnly(' 예시 화면이라 실제 홈페이지는 바뀌지 않습니다.')}`,
      confirmLabel: dirty ? '저장 후 게시' : '게시',
      tone: open ? 'danger' : undefined,
    })
    if (!ok) return
    try {
      const version = dirty || form.version === 0 ? await saveVersion() : form.version
      if (version === null) return
      await publish.run(version)
      toast.success(`${round.title} 지원폼 v${version}을 게시했습니다.${sampleOnly(' (예시: 실제 홈페이지는 바뀌지 않습니다)')}`)
    } catch (e) {
      handleError(e)
    }
  }

  const busy = save.pending || publish.pending
  const isPublished = !dirty && form.version > 0 && form.version === form.publishedVersion
  const criteriaBlock = publishBlock(criteria, questions)
  const choiceCount = questions.filter((q) => isChoice(q.type)).length

  return (
    <div ref={rootRef}>
      <PageHeader
        title="지원폼 작성"
        description="회차마다 지원서 질문을 정합니다. 저장할 때마다 새 버전이 되고, 게시한 버전만 지원자에게 보입니다."
        meta={
          <>
            {form.updatedAt ? `v${form.version} 저장 ${formatDateTimeLong(form.updatedAt)} · ${form.updatedBy}` : '아직 저장한 버전이 없습니다'}
            {dirty && (
              <span className={s.dirty}>
                <span aria-hidden="true">●</span> 저장하지 않은 변경이 있습니다
              </span>
            )}
          </>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setPreview(true)}>
              미리보기
            </Button>
            <Button variant="secondary" busy={save.pending && !publish.pending} disabledReason={busy ? undefined : !dirty ? '바뀐 내용이 없습니다.' : undefined} disabled={busy} onClick={() => void onSave()}>
              저장
            </Button>
            <Button busy={publish.pending} disabledReason={busy ? undefined : isPublished ? '이미 게시한 버전입니다.' : undefined} disabled={busy} onClick={() => void onPublish()}>
              게시
            </Button>
          </>
        }
      />
      <RoundPicker rounds={rounds} current={round} onSelect={onSelect} disabledReason={dirty ? '저장하지 않은 변경이 있어 회차를 바꿀 수 없습니다. 저장한 뒤 바꿔 주세요.' : undefined} />
      <FormTabs rid={round.rid} />

      <section className={s.statusBar} aria-label="게시 상태">
        <p className={s.statusLine}>
          {form.publishedVersion ? <StatusBadge tone="success">v{form.publishedVersion} 게시됨</StatusBadge> : <StatusBadge tone="pending">게시 전</StatusBadge>}
          {form.version > 0 && form.version !== form.publishedVersion && <StatusBadge tone="neutral">v{form.version} 저장됨 · 게시 전</StatusBadge>}
          <span>
            <strong>{round.title}</strong> · 지원 기간 <span className="num">{kstDateTime(round.applyStartAt)}</span> – <span className="num">{kstDateTime(round.applyEndAt)}</span>
          </span>
          <StatusBadge tone={round.applyState === 'OPEN' ? 'success' : 'muted'}>{APPLY_STATE_LABEL[round.applyState]}</StatusBadge>
          <span>
            지원서 <strong className="num">{round.applicationCount}</strong>건
          </span>
        </p>
        <p className={s.statusSub}>
          지원 기간 · 파트는 <Link to={adminPath.recruitRounds}>모집 회차</Link>에서 바꿉니다.
        </p>
        {criteriaBlock && (
          <p className={s.statusWarn}>
            <StatusBadge tone="warning">게시할 수 없음</StatusBadge>
            {criteriaBlock} <Link to={withRid(adminPath.recruitCriteria, round.rid)}>평가 기준으로 가기</Link>
          </p>
        )}
      </section>

      <div className={s.formStack}>
        <Panel title="지원서 질문" description={`기본 정보 다음에 이 순서대로 보입니다 (질문 ${questions.length}개${choiceCount ? ` · 객관식 ${choiceCount}개` : ''}). 순서는 [위로] · [아래로]로 바꿉니다.`}>
          <div className={s.fixedBox}>
            <p className={s.fixedTitle}>
              <IconLock className={s.inlineIcon} />
              기본 정보 · 늘 맨 앞
            </p>
            <ol className={s.fixedList}>
              {APPLICANT_FIELDS.map((f, i) => (
                <li key={f.key}>
                  <span className="num">{i + 1}</span> {f.label}
                  {!f.required && ' (선택)'}
                </li>
              ))}
              <li>
                <span className="num">{APPLICANT_FIELDS.length + 1}</span> 지원 파트{round.tracks.length > 0 && ` (${round.tracks.map(trackLabel).join(' · ')})`}
              </li>
            </ol>
            <p className={s.fixedHelp}>지원자 목록 · 중복 지원 확인 · 합격 후 계정 생성에 쓰므로 고칠 수 없습니다. 맨 아래 개인정보 · AI 채점 동의도 늘 붙습니다. AI 채점에는 보내지 않습니다.</p>
          </div>

          {questions.length === 0 ? (
            <EmptyState title="추가한 질문이 없습니다." description="[+ 질문 추가]로 단답형 · 장문형 · 객관식 · 링크 질문을 만듭니다." />
          ) : (
            <ol className={s.qlist}>
              {questions.map((q, i) => (
                <QuestionCard
                  key={q.questionId}
                  q={q}
                  no={i + 1}
                  first={i === 0}
                  last={i === questions.length - 1}
                  tracks={round.tracks}
                  errors={{ title: errors[`q.${q.questionId}.title`], options: errors[`q.${q.questionId}.options`], maxLength: errors[`q.${q.questionId}.maxLength`] }}
                  onChange={(next) => {
                    setQuestion(next)
                    clearError(`q.${q.questionId}.`)
                  }}
                  onMove={(dir) => move(q, dir)}
                  onRemove={() => void remove(q)}
                  onAddOption={() => addOption(q)}
                  onRemoveOption={(index) => removeOption(q, index)}
                />
              ))}
            </ol>
          )}
          <Button ref={addRef} variant="secondary" className={s.addQuestion} onClick={add} disabledReason={questions.length >= QUESTIONS_MAX ? `질문은 ${QUESTIONS_MAX}개까지 넣을 수 있습니다.` : undefined}>
            + 질문 추가
          </Button>
        </Panel>
      </div>
      {announcer.node}

      <FormPreviewDialog open={preview} onClose={() => setPreview(false)} round={round} questions={questions} />
    </div>
  )
}
