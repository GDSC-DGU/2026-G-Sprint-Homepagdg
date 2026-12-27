import { useId, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAction } from '../boards/useAction'
import { useLeaveGuard } from '../boards/useLeaveGuard'
import { actorLabel } from '../data/common/accounts'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { GUIDE_PART_MAX, guideErrors, joinGuide, splitGuide, type Guide } from '../data/recruit/criteriaGuide'
import { CRITERIA_FULL, CRITERIA_ITEMS_MAX, CRITERIA_NAME_MAX, CRITERIA_WEIGHT_TOTAL, roundState, validateCriteriaItems, weightTotal, type RoundCriteria, type RoundQuestion } from '../data/recruit/rounds'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath, screenById } from '../screens'
import { Button, ButtonLink, CheckGroup, EmptyState, Facts, PageHeader, SaveBar, StatusBadge, TextArea, TextField, focusFirstInvalid, formatWhen, hasErrors, useConfirm, useToast } from '../ui'
import { IconChevron, IconPlus } from '../ui/icons'
import { RoundFrame, type RoundView } from './RoundFrame'
import { RoundPicker } from './RoundPicker'
import { StepLine } from './RoundSteps'
import { withRid } from './useRound'
import s from './setup.module.css'

const screen = screenById('P-ARC-07')

/** 화면의 평가 항목 하나. 배점은 쓰는 중이라 글자로, 가이드는 두 칸으로 */
interface Item extends Guide {
  itemId: string
  name: string
  weight: string
  questionIds: string[]
}
type ItemErrors = Partial<Record<'name' | 'weight' | 'questionIds' | 'high' | 'low', string>>

let seq = 0
const newItemId = () => `item-${Date.now().toString(36)}-${++seq}`
const fromCriteria = (c: RoundCriteria): Item[] => c.items.map((it) => ({ itemId: it.itemId, name: it.name, weight: String(it.weight), questionIds: [...it.questionIds], ...splitGuide(it.guide) }))
const toInput = (it: Item) => ({ itemId: it.itemId, name: it.name.trim(), questionIds: it.questionIds, guide: joinGuide(it), weight: Number(it.weight) })
const snapshot = (items: readonly Item[]) => JSON.stringify(items.map((it) => [it.name.trim(), it.weight, it.questionIds, it.high.trim(), it.low.trim()]))

/** 항목마다의 오류. 배점 합계는 따로 (합계 줄에 보인다) */
function validateItems(items: readonly Item[], questionIds: readonly string[]): Record<string, ItemErrors> {
  const found = validateCriteriaItems(items.map(toInput), questionIds)
  const out: Record<string, ItemErrors> = {}
  items.forEach((it, i) => {
    const pick = (k: string) => found[`items.${i}.${k}`]
    const e: ItemErrors = { name: pick('name'), weight: pick('weight'), questionIds: pick('questionIds'), ...guideErrors(it) }
    if (hasErrors(e)) out[it.itemId] = e
  })
  return out
}

/**
 * 평가 기준 (P-ARC-07, F-RCT-004, API-RCT-012 · 013). 위에서 모집 회차를 고른다.
 * 항목 이름 · 배점 · 채점할 질문 · 높은 점수와 낮은 점수 기준. 배점 합계가 100점일 때만 저장한다 (항목 20개 · 항목마다 질문 10개까지).
 * 채점할 질문은 가장 최근에 저장한 질문에서 고른다 (기본 정보는 AI 에 보내지 않으므로 고를 수 없다). 질문이 지워졌으면 빼고 다시 저장하게 한다.
 * 저장하면 새 버전이 되고, 이전 기준으로 채점된 지원서 수(needsRescore)를 알려 준다. 마감한 회차는 보기만 한다.
 */
export function RecruitCriteriaPage() {
  return <RoundFrame screen={screen} empty="평가 기준은 회차마다 따로 정합니다. 모집 회차를 먼저 만들어 주세요.">{(view) => <CriteriaEditor key={view.round.rid} {...view} />}</RoundFrame>
}

function CriteriaEditor({ round, rounds, select, progress, now, refresh }: RoundView) {
  const { form, criteria } = progress
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()

  const readOnly = roundState(round, now) === 'CLOSED'
  const questions = form.questions
  const known = questions.map((q) => q.questionId)

  const [items, setItems] = useState<Item[]>(() => fromCriteria(criteria))
  const [openId, setOpenId] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, ItemErrors>>({})
  const saved = fromCriteria(criteria)
  const edited = snapshot(items) !== snapshot(saved)

  // 저장본이 바뀌면(저장함 · 다른 운영진이 고침 · 예시 데이터 초기화) 새로 채운다. 고치던 중이면 쓰던 내용은 남긴다
  const [seen, setSeen] = useState(criteria.items)
  if (seen !== criteria.items) {
    const wasEdited = snapshot(items) !== snapshot(fromCriteria({ ...criteria, items: seen }))
    setSeen(criteria.items)
    if (!wasEdited) setItems(saved)
  }

  /** 질문이 삭제되어 채점할 수 없는 항목이 있다: 그 질문을 빼고 다시 저장해야 게시할 수 있다 */
  const broken = !readOnly && items.some((it) => it.questionIds.some((id) => !known.includes(id)))
  const shown = broken ? items.map((it) => ({ ...it, questionIds: it.questionIds.filter((id) => known.includes(id)) })) : items
  const dirty = edited || broken
  useLeaveGuard(edited, true)

  const rootRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  const focusLater = (selector: string) => requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(selector)?.focus())
  const save = useAction(async (list: readonly Item[]) => {
    const r = await repos.recruit.saveRoundCriteria(round.rid, list.map(toInput))
    await refresh()
    return r
  })

  const total = weightTotal(shown)
  const gap = CRITERIA_WEIGHT_TOTAL - total

  const patch = (id: string, next: Partial<Item>) => {
    setItems(shown.map((it) => (it.itemId === id ? { ...it, ...next } : it)))
    if (errors[id]) setErrors((e) => ({ ...e, [id]: Object.fromEntries(Object.entries(e[id] ?? {}).filter(([k]) => !(k in next))) }))
  }
  const add = () => {
    if (shown.length >= CRITERIA_ITEMS_MAX) return toast.info(CRITERIA_FULL)
    const itemId = newItemId()
    // 남은 배점을 미리 넣어 둔다
    setItems([...shown, { itemId, name: '', weight: gap > 0 ? String(gap) : '', questionIds: [], high: '', low: '' }])
    setOpenId(itemId)
    focusLater(`[data-item-name="${itemId}"]`)
  }
  const remove = async (it: Item, index: number) => {
    const ok = await confirm({
      title: '평가 항목을 삭제할까요?',
      body: '삭제한 뒤 배점 합계를 100점으로 다시 맞춰 주세요.',
      items: [`${it.name.trim() || '새 항목'}, ${Number(it.weight) || 0}점`],
      confirmLabel: '항목 삭제하기',
      tone: 'danger',
    })
    if (!ok) return
    const rest = shown.filter((x) => x.itemId !== it.itemId)
    setItems(rest)
    setOpenId(null)
    toast.success('평가 항목을 삭제했습니다.', { label: '되돌리기', onClick: () => setItems((list) => [...list.slice(0, index), it, ...list.slice(index)]) })
    const next = rest[index] ?? rest[index - 1]
    focusLater(next ? `[data-item="${next.itemId}"]` : '[data-add]')
  }

  const onSave = async () => {
    const found = validateItems(shown, known)
    setErrors(found)
    const bad = shown.find((it) => found[it.itemId])
    if (bad) {
      setOpenId(bad.itemId)
      requestAnimationFrame(() => focusFirstInvalid(rootRef.current))
      return
    }
    if (gap !== 0 || shown.length === 0) return toast.info(shown.length ? `배점 합계가 ${total}점입니다. ${CRITERIA_WEIGHT_TOTAL}점으로 맞춘 뒤 저장해 주세요.` : '평가 항목을 하나 이상 추가해 주세요.')
    try {
      const r = await save.run(shown)
      const text = '평가 기준을 저장했습니다.'
      if (r.needsRescore > 0) toast.success(`${text} 이전 기준으로 채점한 지원서가 ${r.needsRescore}건 있습니다. 지원자 화면에서 다시 채점할 수 있습니다.`)
      else if (round.status === 'DRAFT') toast.success(text, { label: next.label, onClick: () => navigate(next.to) })
      else toast.success(`${text} 다음 채점부터 적용됩니다.`)
      requestAnimationFrame(() => headRef.current?.focus({ preventScroll: true }))
    } catch (e) {
      toast.error(isAdminRepoError(e) && e.fields ? (Object.values(e.fields)[0] ?? errorMessage(e)) : errorMessage(e))
    }
  }

  const next = form.status === 'PUBLISHED' ? { label: '모집 예약하러 가기', to: withRid(adminPath.recruitRounds, round.rid) } : { label: '지원서 게시하러 가기', to: withRid(adminPath.recruitForm, round.rid) }
  const hasSaved = criteria.version > 0
  const badge = broken && !edited ? <StatusBadge tone="warning">수정 필요</StatusBadge> : dirty ? <StatusBadge tone="warning">저장 전</StatusBadge> : hasSaved ? <StatusBadge tone="muted">저장 완료</StatusBadge> : null
  const savedText = criteria.updated ? `${dirty ? '마지막 저장 ' : ''}${formatWhen(criteria.updated.at, now)}, ${actorLabel(criteria.updated.by)}` : hasSaved ? '' : '아직 저장한 평가 기준이 없습니다.'

  return (
    <div ref={rootRef}>
      <PageHeader title={screen.title} description={screen.summary} actions={!dirty && hasSaved && round.status === 'DRAFT' && <ButtonLink to={next.to}>{next.label}</ButtonLink>} />
      <div className={s.roundBar}>
        <RoundPicker rounds={rounds} current={round} onSelect={select} />
        {badge}
        {savedText && <span className={s.soft}>{savedText}</span>}
      </div>
      <StepLine round={round} progress={progress} now={now} />

      <h2 ref={headRef} tabIndex={-1} className={`visually-hidden ${s.quiet}`}>
        평가 항목 {shown.length}개
      </h2>
      {shown.length > 0 ? (
        <div className={s.card}>
          <p className={s.critHead} aria-hidden="true">
            <span>평가 항목</span>
            <span>배점</span>
          </p>
          <ol className={s.items}>
            {shown.map((it, i) => (
              <CriteriaRow
                key={it.itemId}
                item={it}
                questions={questions}
                open={openId === it.itemId}
                readOnly={readOnly}
                errors={errors[it.itemId] ?? {}}
                onToggle={() => {
                  setOpenId(openId === it.itemId ? null : it.itemId)
                  if (openId === it.itemId) focusLater(`[data-item="${it.itemId}"]`)
                }}
                onChange={(next) => patch(it.itemId, next)}
                onRemove={() => void remove(it, i)}
              />
            ))}
          </ol>
          <div className={s.total} data-off={gap !== 0 || undefined}>
            {readOnly ? (
              <p className={s.soft}>마감한 회차라 수정할 수 없습니다.</p>
            ) : (
              <Button variant="secondary" data-add="" onClick={add}>
                <IconPlus />
                항목 추가하기
              </Button>
            )}
            <p aria-live="polite" aria-atomic="true">
              <span>{gap === 0 ? '합계' : `${gap > 0 ? `${gap}점이 부족합니다` : `${-gap}점을 초과했습니다`}. 합계를 100점으로 맞춰 주세요`}</span> <b>{total}점</b>
            </p>
          </div>
        </div>
      ) : (
        <div className={`${s.card} ${s.cardEmpty}`}>
          {questions.length === 0 ? (
            <EmptyState title="질문을 먼저 작성해 주세요" description="저장한 질문 중에서 채점할 질문을 선택해 만듭니다." action={<ButtonLink to={withRid(adminPath.recruitForm, round.rid)}>질문 작성하러 가기</ButtonLink>} />
          ) : (
            <EmptyState
              title="아직 평가 항목이 없습니다"
              description="채점에 사용할 항목을 추가해 주세요."
              action={
                !readOnly && (
                  <Button data-add="" onClick={add}>
                    첫 항목 추가하기
                  </Button>
                )
              }
            />
          )}
        </div>
      )}
      <p className={s.footNote}>AI에는 여기에서 선택한 질문의 답변만 보내고 이름, 학번, 학과, 이메일, 연락처는 보내지 않습니다. 점수는 참고용이며 합격 여부는 운영진이 결정합니다.</p>

      {dirty && (
        <SaveBar message={broken && !edited ? '삭제된 질문을 채점 대상에서 뺐습니다. 평가 기준을 확인하고 저장해 주세요.' : undefined}>
          <Button busy={save.pending} onClick={() => void onSave()}>
            평가 기준 저장하기
          </Button>
        </SaveBar>
      )}
    </div>
  )
}

/** 평가 항목 한 줄: 이름과 채점할 질문 번호 | 배점. 누르면 아래로 펼쳐 고친다 */
function CriteriaRow({ item, questions, open, readOnly, errors, onToggle, onChange, onRemove }: { item: Item; questions: readonly RoundQuestion[]; open: boolean; readOnly: boolean; errors: ItemErrors; onToggle: () => void; onChange: (next: Partial<Item>) => void; onRemove: () => void }) {
  const id = useId()
  const name = item.name.trim() || '새 항목'
  const picked = questions.flatMap((q, i) => (item.questionIds.includes(q.questionId) ? [{ no: i + 1, title: q.title }] : []))
  const label = (no: number, title: string): ReactNode => `${no}. ${title}`
  return (
    <li className={s.item}>
      <div className={s.itemHead}>
        <button type="button" className={s.itemToggle} aria-expanded={open} aria-controls={open ? id : undefined} data-item={item.itemId} onClick={onToggle}>
          <span className={s.itemName}>
            <span>{name}</span>
            <span className={s.itemSub} data-missing={picked.length === 0 || undefined}>
              {picked.length ? `질문 ${picked.map((q) => q.no).join(', ')}번 답변을 채점합니다` : '채점할 질문을 선택해 주세요.'}
            </span>
          </span>
        </button>
        {readOnly ? (
          <b className={s.weight}>{item.weight}점</b>
        ) : (
          <span className={s.weight}>
            <label htmlFor={`${id}-w`} className="visually-hidden">
              {name} 배점
            </label>
            <input
              id={`${id}-w`}
              inputMode="numeric"
              autoComplete="off"
              value={item.weight}
              aria-invalid={errors.weight ? true : undefined}
              aria-describedby={errors.weight ? `${id}-w-error` : undefined}
              onChange={(e) => onChange({ weight: e.target.value.replace(/\D/g, '').slice(0, 3) })}
            />
            <span>점</span>
          </span>
        )}
        <span className={s.chevron} data-open={open || undefined} aria-hidden="true" onClick={onToggle}>
          <IconChevron dir="down" />
        </span>
      </div>
      {errors.weight && (
        <p id={`${id}-w-error`} className={`${s.error} ${s.weightError}`}>
          {errors.weight}
        </p>
      )}
      {open && (
        <div id={id} className={s.itemBody}>
          {readOnly ? (
            <Facts
              items={[
                ['채점할 질문', <span key="q" className={s.pre}>{picked.map((q) => label(q.no, q.title)).join('\n') || '-'}</span>],
                ['높은 점수 기준', <span key="h" className={s.pre}>{item.high || '-'}</span>],
                ['낮은 점수 기준', <span key="l" className={s.pre}>{item.low || '-'}</span>],
              ]}
            />
          ) : (
            <div className={s.editor}>
              <TextField label="항목 이름" required data-item-name={item.itemId} className={s.nameField} value={item.name} limit={CRITERIA_NAME_MAX} placeholder="예: 협업 경험" error={errors.name} onChange={(e) => onChange({ name: e.target.value })} />
              <CheckGroup legend="채점할 질문" look="list" options={questions.map((q, i) => ({ value: q.questionId, label: label(i + 1, q.title) }))} values={item.questionIds} error={errors.questionIds} onChange={(questionIds) => onChange({ questionIds })} />
              <div className={s.guides}>
                <TextArea label="높은 점수 기준" required rows={3} limit={GUIDE_PART_MAX} value={item.high} error={errors.high} placeholder="예: 맡은 역할과 해결 과정이 드러남" onChange={(e) => onChange({ high: e.target.value })} />
                <TextArea label="낮은 점수 기준" required rows={3} limit={GUIDE_PART_MAX} value={item.low} error={errors.low} placeholder="예: 결과만 있고 본인 역할이 드러나지 않음" onChange={(e) => onChange({ low: e.target.value })} />
              </div>
              <div className={s.itemFoot}>
                <Button variant="dangerLine" size="xs" aria-label={`${name} 항목 삭제하기`} onClick={onRemove}>
                  항목 삭제하기
                </Button>
                <Button variant="secondary" size="xs" aria-label={`${name} 항목 접기`} onClick={onToggle}>
                  접기
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  )
}
