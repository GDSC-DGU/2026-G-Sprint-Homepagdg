import { DEFAULT_MAX, trackLabel } from '@/features/apply/data/rules'
import { hasMaxLength, isChoice, OPTION_MAX_LENGTH, OPTIONS_MAX, QUESTION_DESC_MAX, QUESTION_TITLE_MAX, QUESTION_TYPE_LABEL, type RoundQuestion, type RoundQuestionType } from '../data/recruit/rounds'
import { Checkbox, SelectField, TextField } from '../ui'
import { IconErrorMark } from '../ui/icons'
import { Button } from './badges'
import s from './recruit.module.css'

const TYPE_OPTIONS = (Object.keys(QUESTION_TYPE_LABEL) as RoundQuestionType[]).map((t) => ({ value: t, label: QUESTION_TYPE_LABEL[t] }))

export interface QuestionCardProps {
  q: RoundQuestion
  /** 화면 번호 (1부터, 기본 정보 다음) */
  no: number
  first: boolean
  last: boolean
  /** 회차의 지원 파트 (이 파트 지원자에게만 보이기) */
  tracks: readonly string[]
  errors: { title?: string; options?: string; maxLength?: string }
  onChange: (next: RoundQuestion) => void
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
  onAddOption: () => void
  onRemoveOption: (index: number) => void
}

/** 유형을 바꿀 때: 선택형이면 선택지 2칸부터, 아니면 선택지 · 상한 밖 최대 글자 수를 버린다 */
function retype(q: RoundQuestion, type: RoundQuestionType): RoundQuestion {
  const next: RoundQuestion = { ...q, type }
  if (isChoice(type)) next.options = (q.options?.length ?? 0) >= 2 ? q.options : [...(q.options ?? []), '', ''].slice(0, Math.max(2, q.options?.length ?? 0))
  else delete next.options
  const cap = DEFAULT_MAX[type]
  if (cap === undefined || (next.maxLength !== undefined && next.maxLength > cap)) delete next.maxLength
  return next
}

/**
 * 질문 카드 하나 (F-RCT-002, API-RCT-010): 질문 · 설명 · 유형(단답 · 장문 · 하나 고르기 · 여러 개 고르기 · 링크) · 필수 ·
 * 최대 글자 수(주관식 · 링크, 비우면 기본 상한) · 선택지(2개 이상) · 보일 파트 · 순서 · 삭제.
 * 순서는 [위로] · [아래로]. 막힌 버튼은 숨기지 않고 이유를 읽힌다.
 */
export function QuestionCard({ q, no, first, last, tracks, errors, onChange, onMove, onRemove, onAddOption, onRemoveOption }: QuestionCardProps) {
  const label = q.title.trim() ? `질문 ${no}` : `질문 ${no} (내용 없음)`
  const options = q.options ?? []
  const cap = DEFAULT_MAX[q.type]
  const only = q.trackOnly ?? []
  return (
    <li className={s.qcard} data-question-id={q.questionId}>
      <div className={s.qcardHead}>
        <h3 className={s.qcardTitle}>
          질문 {no}
          <span className={s.qcardMeta}>
            {QUESTION_TYPE_LABEL[q.type]} · {q.required ? '필수' : '선택'}
            {only.length > 0 && ` · ${only.map(trackLabel).join(' · ')}만`}
          </span>
        </h3>
        <div className={s.qcardTools}>
          <Button variant="secondary" size="xs" data-move={`${q.questionId}:up`} aria-label={`${label} 위로`} disabledReason={first ? '맨 위 질문입니다.' : undefined} onClick={() => onMove(-1)}>
            위로
          </Button>
          <Button variant="secondary" size="xs" data-move={`${q.questionId}:down`} aria-label={`${label} 아래로`} disabledReason={last ? '맨 아래 질문입니다.' : undefined} onClick={() => onMove(1)}>
            아래로
          </Button>
          <Button variant="secondary" size="xs" aria-label={`${label} 삭제`} onClick={onRemove}>
            삭제
          </Button>
        </div>
      </div>

      <div className={s.qcardBody}>
        <TextField
          label="질문 내용"
          data-question-title={q.questionId}
          value={q.title}
          limit={QUESTION_TITLE_MAX}
          error={errors.title}
          placeholder="예: 지원 동기를 적어 주세요."
          onChange={(e) => onChange({ ...q, title: e.target.value })}
        />
        <TextField label="설명" optional value={q.description ?? ''} limit={QUESTION_DESC_MAX} placeholder="질문 아래 작은 글씨로 보입니다." onChange={(e) => onChange({ ...q, description: e.target.value })} />
        <div className={s.qcardRow}>
          <SelectField label="질문 유형" options={TYPE_OPTIONS} value={q.type} className={s.typeField} onChange={(e) => onChange(retype(q, e.target.value as RoundQuestionType))} />
          {hasMaxLength(q.type) && (
            <TextField
              label="최대 글자 수"
              optional
              type="number"
              inputMode="numeric"
              min={1}
              max={cap}
              className={s.maxField}
              value={q.maxLength === undefined ? '' : String(q.maxLength)}
              placeholder={String(cap)}
              error={errors.maxLength}
              help={`비우면 ${cap}자`}
              onChange={(e) => {
                const v = e.target.value.trim()
                const next = { ...q }
                if (v === '') delete next.maxLength
                else next.maxLength = Number(v)
                onChange(next)
              }}
            />
          )}
          <Checkbox label="필수 질문" checked={q.required} description="지원자 화면에 * 로 표시됩니다." className={s.requiredCheck} onChange={(e) => onChange({ ...q, required: e.target.checked })} />
        </div>

        {isChoice(q.type) && (
          <fieldset className={s.options} aria-describedby={errors.options ? `${q.questionId}-options-error` : undefined} aria-invalid={errors.options ? true : undefined}>
            <legend className={s.optionsLegend}>선택지 (2개 이상)</legend>
            <ol className={s.optionList}>
              {options.map((opt, i) => (
                <li key={i} className={s.optionRow}>
                  <TextField
                    label={`선택지 ${i + 1}`}
                    hideLabel
                    data-option={`${q.questionId}:${i}`}
                    value={opt}
                    maxLength={OPTION_MAX_LENGTH}
                    placeholder={`선택지 ${i + 1}`}
                    onChange={(e) => onChange({ ...q, options: options.map((o, j) => (j === i ? e.target.value : o)) })}
                  />
                  <Button variant="secondary" size="xs" aria-label={`${label}의 선택지 ${i + 1} 삭제`} disabledReason={options.length <= 2 ? '선택지는 2개 이상이어야 합니다.' : undefined} onClick={() => onRemoveOption(i)}>
                    삭제
                  </Button>
                </li>
              ))}
            </ol>
            {errors.options && (
              <p id={`${q.questionId}-options-error`} className={s.fieldError}>
                <IconErrorMark />
                {errors.options}
              </p>
            )}
            <Button variant="ghost" size="xs" data-add-option={q.questionId} disabledReason={options.length >= OPTIONS_MAX ? `선택지는 ${OPTIONS_MAX}개까지 둘 수 있습니다.` : undefined} onClick={onAddOption}>
              + 선택지 추가
            </Button>
          </fieldset>
        )}

        {tracks.length > 1 && (
          <fieldset className={s.trackPick}>
            <legend className={s.optionsLegend}>보일 파트</legend>
            <p className={s.help}>아무것도 고르지 않으면 모든 지원자에게 보입니다.</p>
            <div className={s.trackChecks}>
              {tracks.map((t) => (
                <Checkbox
                  key={t}
                  label={trackLabel(t)}
                  checked={only.includes(t)}
                  onChange={(e) => {
                    const nextOnly = e.target.checked ? [...only, t] : only.filter((x) => x !== t)
                    const next = { ...q }
                    if (nextOnly.length) next.trackOnly = nextOnly
                    else delete next.trackOnly
                    onChange(next)
                  }}
                />
              ))}
            </div>
          </fieldset>
        )}
      </div>
    </li>
  )
}
