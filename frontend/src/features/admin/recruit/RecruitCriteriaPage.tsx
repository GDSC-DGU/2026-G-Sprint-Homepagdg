import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { actorLabel, adminKeys, errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import {
  CRITERIA_GUIDE_MAX,
  CRITERIA_ITEMS_MAX,
  CRITERIA_NAME_MAX,
  CRITERIA_QUESTIONS_MAX,
  CRITERIA_WEIGHT_TOTAL,
  validateCriteriaItems,
  weightTotal,
  type Recruitment,
  type RoundCriteria,
  type RoundForm,
} from '../data/recruit/rounds'
import { adminPath } from '../screens'
import { Checkbox, EmptyState, PageHeader, Panel, StatusBadge, TextArea, TextField, deleteConfirm, focusFirstInvalid, formatDateTimeLong, useConfirm, useToast } from '../ui'
import { IconErrorMark, IconInfo } from '../ui/icons'
import { Button, FormTabs } from './badges'
import { useAction, useAnnouncer, useLeaveGuard } from './hooks'
import { RoundPicker } from './RoundPicker'
import { useRound, withRid } from './useRound'
import s from './recruit.module.css'

interface EditItem {
  key: string
  itemId: string
  name: string
  weight: string
  questionIds: string[]
  guide: string
}

let seq = 0
const newKey = () => `item-${Date.now().toString(36)}-${++seq}`
const fromCriteria = (c: RoundCriteria): EditItem[] => c.items.map((it) => ({ key: newKey(), itemId: it.itemId, name: it.name, weight: String(it.weight), questionIds: [...it.questionIds], guide: it.guide }))
const snapshot = (items: readonly EditItem[]) => JSON.stringify(items.map((it) => ({ name: it.name.trim(), weight: it.weight.trim(), questionIds: it.questionIds, guide: it.guide.trim() })))

/**
 * 평가 기준 설정 (P-ARC-07, F-RCT-004, API-RCT-012 · 013). 지원폼 작성의 '평가 기준' 탭, 위에서 모집 회차를 고른다.
 * 항목명 · 가중치 · 평가할 질문 · 평가 가이드. 가중치 합계가 100일 때만 저장한다 (항목 20개 · 항목당 질문 10개 · 가이드 2000자까지).
 * 저장하면 새 버전이 되고, 이전 버전으로 채점된 지원서 수(needsRescore)를 알려 준다. 다시 채점은 지원서마다 한다 (API-RCT-014).
 * 평가할 질문은 이 회차의 가장 최근 지원폼 버전에서 고른다 (기본 정보는 AI 에 보내지 않으므로 고를 수 없다).
 */
export function RecruitCriteriaPage() {
  const repos = useAdminRepos()
  const round = useRound()
  const rid = round.rid
  const criteria = useQuery({ queryKey: adminKeys.section('recruit', 'round-criteria', rid), queryFn: () => repos.recruit.getRoundCriteria(rid!), enabled: !!rid })
  const form = useQuery({ queryKey: adminKeys.section('recruit', 'round-form', rid), queryFn: () => repos.recruit.getRoundForm(rid!), enabled: !!rid })
  const header = <PageHeader title="평가 기준 설정" description="자동 점수(AI 채점)에 쓰는 평가 항목과 가중치를 회차마다 정합니다. 가중치 합계가 100일 때만 저장할 수 있습니다." />

  if (round.list.data && !round.current) {
    return (
      <>
        {header}
        <EmptyState
          title="모집 회차가 없습니다."
          description="평가 기준은 회차마다 따로 있습니다. 먼저 모집 회차를 만들어 주세요."
          action={
            <Link className="btn-primary" to={adminPath.recruitRounds}>
              모집 회차로 가기
            </Link>
          }
        />
      </>
    )
  }
  if (!round.current || !criteria.data || !form.data) {
    const failed = round.list.isError || criteria.isError || form.isError
    return (
      <>
        {header}
        <FormTabs rid={rid} />
        {failed ? (
          <EmptyState
            title="평가 기준을 불러오지 못했습니다."
            description={errorMessage(round.list.error ?? criteria.error ?? form.error)}
            action={<Button onClick={() => void (round.list.refetch(), criteria.refetch(), form.refetch())}>다시 불러오기</Button>}
          />
        ) : (
          <p className={s.loading} role="status">
            평가 기준을 불러오는 중입니다…
          </p>
        )}
      </>
    )
  }
  return <CriteriaEditor key={`${round.current.rid}:${criteria.data.version}`} round={round.current} rounds={round.rounds} onSelect={round.select} criteria={criteria.data} form={form.data} />
}

function CriteriaEditor({ round, rounds, onSelect, criteria, form }: { round: Recruitment; rounds: readonly Recruitment[]; onSelect: (rid: string) => void; criteria: RoundCriteria; form: RoundForm }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const [items, setItems] = useState<EditItem[]>(() => fromCriteria(criteria))
  const [baseline, setBaseline] = useState(() => snapshot(items))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const rootRef = useRef<HTMLDivElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const announcer = useAnnouncer()
  const save = useAction((list: EditItem[]) =>
    repos.recruit.saveRoundCriteria(
      round.rid,
      list.map((it) => ({ itemId: it.itemId, name: it.name, questionIds: it.questionIds, guide: it.guide, weight: Number(it.weight) })),
    ),
  )

  const dirty = snapshot(items) !== baseline
  useLeaveGuard(dirty)

  const questions = form.questions
  const numberOf = (id: string) => questions.findIndex((q) => q.questionId === id) + 1
  const total = weightTotal(items)

  const patch = (key: string, next: Partial<EditItem>) => setItems(items.map((it) => (it.key === key ? { ...it, ...next } : it)))
  const focusLater = (selector: string) => requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(selector)?.focus())
  const add = () => {
    const key = newKey()
    const it: EditItem = { key, itemId: key, name: '', weight: '', questionIds: [], guide: '' }
    setItems([...items, it])
    announcer.say(`평가 항목 ${items.length + 1}을 추가했습니다.`)
    focusLater(`[data-item-name="${it.key}"]`)
  }
  const remove = async (it: EditItem, index: number) => {
    if (!(await confirm(deleteConfirm('평가 항목', 1, `${it.name.trim() ? `'${it.name.trim()}' ` : ''}항목을 지웁니다. 저장하기 전에는 자동 점수에 반영되지 않습니다.`)))) return
    const rest = items.filter((x) => x.key !== it.key)
    setItems(rest)
    setErrors({})
    announcer.say(`평가 항목 ${index + 1}을 삭제했습니다. 가중치 합계 ${weightTotal(rest)}.`)
    const next = rest[index] ?? rest[index - 1]
    if (next) focusLater(`[data-item-name="${next.key}"]`)
    else requestAnimationFrame(() => addRef.current?.focus())
  }

  const onSave = async () => {
    const fields = validateCriteriaItems(items, questions.map((q) => q.questionId))
    setErrors(fields)
    if (Object.keys(fields).length) {
      requestAnimationFrame(() => focusFirstInvalid(rootRef.current))
      if (fields.total && Object.keys(fields).length === 1) toast.error(fields.total)
      if (fields.items) toast.error(fields.items)
      return
    }
    try {
      const r = await save.run(items)
      setBaseline(snapshot(items))
      toast.success(
        r.needsRescore > 0
          ? `평가 기준 v${r.version}을 저장했습니다. 이전 기준으로 채점된 지원서가 ${r.needsRescore}건 있습니다. 지원서마다 [다시 채점]으로 새 기준을 적용할 수 있습니다.`
          : `평가 기준 v${r.version}을 저장했습니다. 이후 채점부터 새 기준을 씁니다.`,
      )
    } catch (e) {
      if (isAdminRepoError(e) && e.fields) setErrors(e.fields)
      toast.error(errorMessage(e))
    }
  }

  const gap = CRITERIA_WEIGHT_TOTAL - total
  const totalState = items.length === 0 ? null : gap === 0 ? { tone: 'success' as const, text: '100' } : gap > 0 ? { tone: 'warning' as const, text: `${gap} 모자람` } : { tone: 'warning' as const, text: `${-gap} 넘음` }
  const saveBlocked =
    items.length === 0
      ? '평가 항목을 1개 이상 추가해 주세요.'
      : gap !== 0
        ? `가중치 합계가 100이어야 저장할 수 있습니다 (지금 ${total}).`
        : !dirty && criteria.version > 0
          ? '바뀐 내용이 없습니다.'
          : undefined

  return (
    <div ref={rootRef}>
      <PageHeader
        title="평가 기준 설정"
        description="자동 점수(AI 채점)에 쓰는 평가 항목과 가중치를 회차마다 정합니다. 가중치 합계가 100일 때만 저장할 수 있습니다."
        meta={
          <>
            {criteria.updated
              ? `기준 v${criteria.version} · 마지막 수정 ${formatDateTimeLong(criteria.updated.at)} · ${actorLabel(criteria.updated.by)}`
              : criteria.version > 0
                ? `기준 v${criteria.version}`
                : '아직 저장한 평가 기준이 없습니다.'}
            {dirty && (
              <span className={s.dirty}>
                <span aria-hidden="true">●</span> 저장하지 않은 변경이 있습니다
              </span>
            )}
          </>
        }
      />
      <RoundPicker rounds={rounds} current={round} onSelect={onSelect} disabledReason={dirty ? '저장하지 않은 변경이 있어 회차를 바꿀 수 없습니다. 저장한 뒤 바꿔 주세요.' : undefined} />
      <FormTabs rid={round.rid} />

      <div className={s.infoNote}>
        <IconInfo className={s.noticeIcon} />
        <p>AI에는 항목명 · 평가 가이드와 항목마다 고른 질문의 응답만 보냅니다. 이름 · 학번 · 학과 · 이메일 · 연락처는 보내지 않습니다. 점수는 운영진 검토용 참고 점수이며 합격 여부를 자동으로 정하지 않습니다.</p>
      </div>

      {questions.length === 0 && (
        <div className={s.notice} role="note">
          <IconInfo className={s.noticeIcon} />
          <p>
            평가할 질문이 없습니다. 먼저 <Link to={withRid(adminPath.recruitForm, round.rid)}>지원폼에 질문을 추가하고 저장</Link>해 주세요.
          </p>
        </div>
      )}

      {items.length === 0 ? (
        <div className={s.emptyCriteria}>
          <EmptyState
            title="평가 항목을 추가해 주세요."
            description="항목마다 이름 · 가중치 · 평가할 질문 · 평가 가이드(높은 점수 / 낮은 점수 기준)를 정합니다. 가중치 합계는 100이어야 합니다."
            action={
              <Button ref={addRef} onClick={add} disabledReason={questions.length === 0 ? '평가할 질문이 없습니다. 먼저 지원폼에 질문을 추가해 주세요.' : undefined}>
                + 평가 항목 추가
              </Button>
            }
          />
          {errors.items && (
            <p className={s.fieldError}>
              <IconErrorMark />
              {errors.items}
            </p>
          )}
        </div>
      ) : (
        <>
          <h2 className={s.sectionHeading}>평가 항목 {items.length}개</h2>
          <ol className={s.critList}>
            {items.map((it, i) => (
              <li key={it.key} className={s.qcard}>
                <Panel
                  headingLevel={3}
                  title={
                    <>
                      평가 항목 {i + 1}
                      {it.name.trim() && <span className={s.qcardMeta}>{it.name.trim()}</span>}
                    </>
                  }
                  actions={
                    <Button variant="secondary" size="xs" aria-label={`평가 항목 ${i + 1} 삭제`} onClick={() => void remove(it, i)}>
                      삭제
                    </Button>
                  }
                >
                  <div className={s.critGrid}>
                    <TextField
                      label="항목명"
                      required
                      data-item-name={it.key}
                      value={it.name}
                      limit={CRITERIA_NAME_MAX}
                      placeholder="예: 협업 경험"
                      error={errors[`items.${i}.name`]}
                      onChange={(e) => patch(it.key, { name: e.target.value })}
                    />
                    <TextField
                      label="가중치"
                      required
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100}
                      step={1}
                      value={it.weight}
                      help="1~100, 모두 더해 100"
                      error={errors[`items.${i}.weight`]}
                      onChange={(e) => patch(it.key, { weight: e.target.value })}
                    />
                  </div>
                  <fieldset
                    className={s.questionPick}
                    aria-invalid={errors[`items.${i}.questionIds`] ? true : undefined}
                    aria-describedby={errors[`items.${i}.questionIds`] ? `${it.key}-q-error` : `${it.key}-q-help`}
                  >
                    <legend className={s.optionsLegend}>
                      평가할 질문
                      <span className={s.req} aria-hidden="true">
                        필수
                      </span>
                    </legend>
                    <p id={`${it.key}-q-help`} className={s.help}>
                      이 항목에서 AI가 읽을 응답입니다. 1~{CRITERIA_QUESTIONS_MAX}개 고릅니다 (지원폼 v{form.version} 기준).
                    </p>
                    <div className={s.questionChecks}>
                      {questions.map((q) => (
                        <Checkbox
                          key={q.questionId}
                          label={
                            <>
                              <span className="num">{numberOf(q.questionId)}.</span> {q.title || '(질문 내용 없음)'}
                            </>
                          }
                          checked={it.questionIds.includes(q.questionId)}
                          onChange={(e) => patch(it.key, { questionIds: e.target.checked ? [...it.questionIds, q.questionId] : it.questionIds.filter((x) => x !== q.questionId) })}
                        />
                      ))}
                      {it.questionIds
                        .filter((id) => !questions.some((q) => q.questionId === id))
                        .map((id) => (
                          <Checkbox key={id} label={`지원폼에 없는 질문 (${id})`} checked onChange={() => patch(it.key, { questionIds: it.questionIds.filter((x) => x !== id) })} />
                        ))}
                    </div>
                    {errors[`items.${i}.questionIds`] && (
                      <p id={`${it.key}-q-error`} className={s.fieldError}>
                        <IconErrorMark />
                        {errors[`items.${i}.questionIds`]}
                      </p>
                    )}
                  </fieldset>
                  <TextArea
                    label="평가 가이드"
                    required
                    rows={3}
                    limit={CRITERIA_GUIDE_MAX}
                    value={it.guide}
                    placeholder="높은 점수: … / 낮은 점수: …"
                    help="높은 점수 / 낮은 점수 기준을 문장으로 적어 주세요."
                    error={errors[`items.${i}.guide`]}
                    onChange={(e) => patch(it.key, { guide: e.target.value })}
                  />
                </Panel>
              </li>
            ))}
          </ol>
          <Button ref={addRef} variant="secondary" className={s.addQuestion} disabledReason={items.length >= CRITERIA_ITEMS_MAX ? `평가 항목은 ${CRITERIA_ITEMS_MAX}개까지 둘 수 있습니다.` : undefined} onClick={add}>
            + 평가 항목 추가
          </Button>
        </>
      )}

      <section className={s.saveBar} aria-label="저장">
        <div className={s.totalBox}>
          <p className={s.totalLine} aria-live="polite" aria-atomic="true">
            가중치 합계{' '}
            <strong className="num" data-ok={gap === 0 || undefined}>
              {total}
            </strong>{' '}
            / 100
            {totalState && <StatusBadge tone={totalState.tone}>{totalState.text}</StatusBadge>}
          </p>
          {errors.total && (
            <p className={s.fieldError}>
              <IconErrorMark />
              {errors.total}
            </p>
          )}
        </div>
        <Button busy={save.pending} disabledReason={save.pending ? undefined : saveBlocked} onClick={() => void onSave()}>
          저장
        </Button>
      </section>
      {announcer.node}
    </div>
  )
}
