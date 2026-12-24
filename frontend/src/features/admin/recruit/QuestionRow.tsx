import { useId } from 'react'
import { DEFAULT_MAX, trackLabel } from '@/features/apply/data/rules'
import { keepParticle } from '@/lib/text'
import { OPTION_MAX_LENGTH, OPTIONS_MAX, QUESTION_DESC_MAX, QUESTION_TITLE_MAX, QUESTION_TYPE_LABEL, hasMaxLength, isChoice, type RoundQuestion, type RoundQuestionType } from '../data/recruit/rounds'
import { Button, CheckGroup, Facts, IconButton, RadioGroup, Switch, TextField } from '../ui'
import { IconArrow, IconChevron, IconClose, IconPlus } from '../ui/icons'
import s from './setup.module.css'

const TYPES = (Object.keys(QUESTION_TYPE_LABEL) as RoundQuestionType[]).map((t) => ({ value: t, label: QUESTION_TYPE_LABEL[t] }))

/** 답변 형식을 바꿀 때: 고르는 형식이면 선택지 두 칸부터, 아니면 선택지와 한도를 넘는 최대 글자 수를 버린다 */
function retype(q: RoundQuestion, type: RoundQuestionType): RoundQuestion {
  const next: RoundQuestion = { ...q, type }
  if (isChoice(type)) next.options = [...(q.options ?? []), '', ''].slice(0, Math.max(2, q.options?.length ?? 0))
  else delete next.options
  const cap = DEFAULT_MAX[type]
  if (cap === undefined || (next.maxLength !== undefined && next.maxLength > cap)) delete next.maxLength
  return next
}

/** 줄에 보이는 최대 글자 수. 고르는 형식과 링크는 '-' */
const maxText = (q: RoundQuestion) => (hasMaxLength(q.type) && q.type !== 'URL' ? `${(q.maxLength || DEFAULT_MAX[q.type]!).toLocaleString()}자` : '-')

export interface QuestionErrors {
  title?: string
  description?: string
  options?: string
  maxLength?: string
}

interface Props {
  q: RoundQuestion
  /** 화면 번호 (1부터) */
  no: number
  last: boolean
  open: boolean
  /** 마감한 회차: 보기만 */
  readOnly: boolean
  tracks: readonly string[]
  errors: QuestionErrors
  onToggle: () => void
  onChange: (next: RoundQuestion) => void
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
  onAddOption: () => void
  onRemoveOption: (index: number) => void
}

/**
 * 질문 한 줄 (F-RCT-002, API-RCT-010). 줄을 누르면 아래로 펼쳐 고친다: 질문 · 설명 · 답변 형식 · 선택지 · 최대 글자 수 · 필수 여부 · 표시할 파트.
 * 순서는 화살표로 옮긴다. 맨 위와 맨 아래에서 막힌 화살표는 초점을 잃지 않게 aria-disabled 로 둔다.
 */
export function QuestionRow({ q, no, last, open, readOnly, tracks, errors, onToggle, onChange, onMove, onRemove, onAddOption, onRemoveOption }: Props) {
  const id = useId()
  const title = q.title.trim() || '새 질문'
  const only = q.trackOnly ?? []
  const arrow = (dir: 'up' | 'down', blocked: boolean) => (
    <IconButton label={`질문 ${no} ${dir === 'up' ? '위로' : '아래로'}`} data-move={`${q.questionId}:${dir}`} aria-disabled={blocked || undefined} onClick={() => !blocked && onMove(dir === 'up' ? -1 : 1)}>
      <IconArrow dir={dir} />
    </IconButton>
  )
  return (
    <li className={s.item}>
      <div className={s.itemHead}>
        <button type="button" className={`${s.itemToggle} ${s.question}`} aria-expanded={open} aria-controls={open ? id : undefined} data-question={q.questionId} onClick={onToggle}>
          <span className={s.no}>{no}</span>
          <span className={s.itemName}>
            <span>{keepParticle(title)}</span>
            {only.length > 0 && <span className={s.itemSub}>{only.map(trackLabel).join(', ')} 지원자에게만 표시됩니다</span>}
          </span>
          <span className={s.cell}>{QUESTION_TYPE_LABEL[q.type]}</span>
          <span className={s.cell}>{q.required ? '필수' : '선택'}</span>
          <span className={s.cell} data-end="">
            {maxText(q)}
          </span>
        </button>
        {!readOnly && (
          <span className={s.moves}>
            {arrow('up', no === 1)}
            {arrow('down', last)}
          </span>
        )}
        {/* 마우스로만 누르는 자리: 키보드와 화면 읽기는 왼쪽 버튼을 쓴다 */}
        <span className={s.chevron} data-open={open || undefined} aria-hidden="true" onClick={onToggle}>
          <IconChevron dir="down" />
        </span>
      </div>
      {open && (
        <div id={id} className={`${s.itemBody} ${s.questionBody}`}>
          {readOnly ? (
            <Facts
              items={[
                ['설명', q.description || '-'],
                isChoice(q.type) && ['선택지', <span key="o" className={s.pre}>{(q.options ?? []).join('\n')}</span>],
                ['표시할 파트', only.length ? only.map(trackLabel).join(', ') : '모든 파트'],
              ]}
            />
          ) : (
            <QuestionEditor q={q} no={no} tracks={tracks} errors={errors} onChange={onChange} onRemove={onRemove} onToggle={onToggle} onAddOption={onAddOption} onRemoveOption={onRemoveOption} />
          )}
        </div>
      )}
    </li>
  )
}

function QuestionEditor({ q, no, tracks, errors, onChange, onRemove, onToggle, onAddOption, onRemoveOption }: Pick<Props, 'q' | 'no' | 'tracks' | 'errors' | 'onChange' | 'onRemove' | 'onToggle' | 'onAddOption' | 'onRemoveOption'>) {
  const id = useId()
  const options = q.options ?? []
  const cap = DEFAULT_MAX[q.type]
  return (
    <div className={s.editor}>
      <TextField label="질문" required data-question-title={q.questionId} value={q.title} limit={QUESTION_TITLE_MAX} error={errors.title} placeholder="예: 지원 동기를 알려 주세요." onChange={(e) => onChange({ ...q, title: e.target.value })} />
      <TextField label="설명" optional value={q.description ?? ''} limit={QUESTION_DESC_MAX} error={errors.description} help="질문 아래에 작게 표시됩니다." onChange={(e) => onChange({ ...q, description: e.target.value })} />
      <RadioGroup legend="답변 형식" name={`${id}-type`} look="chips" options={TYPES} value={q.type} onChange={(t) => onChange(retype(q, t))} />
      {isChoice(q.type) && (
        <fieldset className={s.options} aria-describedby={errors.options ? `${id}-options` : undefined}>
          <legend>선택지</legend>
          <ol>
            {options.map((opt, i) => (
              <li key={i}>
                <TextField
                  label={`선택지 ${i + 1}`}
                  hideLabel
                  data-option={`${q.questionId}:${i}`}
                  value={opt}
                  maxLength={OPTION_MAX_LENGTH}
                  placeholder={`선택지 ${i + 1}`}
                  // 빈 칸과 겹친 선택지에만 빨간 테두리
                  aria-invalid={errors.options && (!opt.trim() || options.findIndex((o) => o.trim() === opt.trim()) !== i) ? true : undefined}
                  onChange={(e) => onChange({ ...q, options: options.map((o, j) => (j === i ? e.target.value : o)) })}
                />
                {options.length > 2 && (
                  <IconButton label={`선택지 ${i + 1} 삭제`} onClick={() => onRemoveOption(i)}>
                    <IconClose />
                  </IconButton>
                )}
              </li>
            ))}
          </ol>
          {errors.options && (
            <p id={`${id}-options`} className={s.error}>
              {errors.options}
            </p>
          )}
          {options.length < OPTIONS_MAX && (
            <Button variant="secondary" size="xs" data-add-option={q.questionId} onClick={onAddOption}>
              <IconPlus />
              선택지 추가하기
            </Button>
          )}
        </fieldset>
      )}
      <div className={s.pairRow}>
        {hasMaxLength(q.type) && (
          <TextField
            label="최대 글자 수"
            optional
            unit="자"
            inputMode="numeric"
            className={s.maxField}
            value={q.maxLength === undefined ? '' : String(q.maxLength)}
            placeholder={cap!.toLocaleString()}
            error={errors.maxLength}
            help={`최대 ${cap!.toLocaleString()}자`}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '')
              const next = { ...q }
              if (digits) next.maxLength = Number(digits)
              else delete next.maxLength
              onChange(next)
            }}
          />
        )}
        <div className={s.required}>
          <p className={s.label}>답변 필수 여부</p>
          <Switch checked={q.required} label="필수 답변" onText="필수" offText="선택" onChange={(required) => onChange({ ...q, required })} />
        </div>
      </div>
      {tracks.length > 1 && (
        <CheckGroup
          legend="질문을 표시할 파트"
          all="모든 파트"
          options={tracks.map((t) => ({ value: t, label: trackLabel(t) }))}
          values={q.trackOnly ?? []}
          help="파트를 선택하면 그 파트 지원자에게만 표시됩니다."
          onChange={(only) => {
            const next = { ...q }
            if (only.length) next.trackOnly = only
            else delete next.trackOnly
            onChange(next)
          }}
        />
      )}
      <div className={s.itemFoot}>
        <Button variant="dangerLine" size="xs" aria-label={`${no}번 질문 삭제하기`} onClick={onRemove}>
          질문 삭제하기
        </Button>
        <Button variant="secondary" size="xs" aria-label={`${no}번 질문 접기`} onClick={onToggle}>
          접기
        </Button>
      </div>
    </div>
  )
}
