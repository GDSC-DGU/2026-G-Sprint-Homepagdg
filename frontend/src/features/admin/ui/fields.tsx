import { forwardRef, useId, type CSSProperties, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import s from './controls.module.css'

/**
 * 폼 부품. label 은 늘 진짜 <label for>, 도움말 · 오류 · 글자 수는 aria-describedby 로 입력 칸에 이어진다.
 * 오류가 있으면 aria-invalid + 칸 아래 문장. 제출 때는 ui/forms.ts 의 focusFirstInvalid 로 첫 오류 칸에 초점.
 * 폼에서는 비워도 되는 칸에만 optional 을 준다: 이름표 옆에 '(선택)'이 붙는다. 표시가 없으면 꼭 채우는 칸이다 (공개 지원서와 같은 규칙).
 */
interface FieldBase {
  label: ReactNode
  help?: ReactNode
  /** 오류 문장. 있으면 aria-invalid */
  error?: string | null
  required?: boolean
  /** 비워도 되는 칸: 이름표 옆에 '(선택)' */
  optional?: boolean
  /** label 을 눈에서만 숨김 (표 안 검색 칸처럼 옆에 뜻이 보일 때) */
  hideLabel?: boolean
  className?: string
}

function ids(base: string) {
  return { input: base, help: `${base}-help`, error: `${base}-error`, count: `${base}-count` }
}

/** 오류가 있으면 도움말 자리에 오류를 보인다 (둘이 같은 말을 할 때가 많다) */
function describedBy(i: ReturnType<typeof ids>, help: unknown, error: unknown, count: boolean, extra?: string) {
  return [extra, error ? i.error : help ? i.help : null, count ? i.count : null].filter(Boolean).join(' ') || undefined
}

function FieldText({ i, help, error, count }: { i: ReturnType<typeof ids>; help?: ReactNode; error?: string | null; count?: ReactNode }) {
  if (!help && !error && !count) return null
  return (
    <div className={s.metaRow}>
      {error ? (
        <p id={i.error} className={s.error}>
          {error}
        </p>
      ) : (
        help && (
          <p id={i.help} className={s.help}>
            {help}
          </p>
        )
      )}
      {count}
    </div>
  )
}

function Label({ htmlFor, label, optional, hide }: { htmlFor: string; label: ReactNode; optional?: boolean; hide?: boolean }) {
  return (
    <label htmlFor={htmlFor} className={hide ? 'visually-hidden' : s.label}>
      {label}
      {optional && <span className={s.opt}>(선택)</span>}
    </label>
  )
}

/** 글자 수. 앞뒤 빈칸은 저장할 때 빠지므로 세지 않는다 (공개 글쓰기와 같다) */
const measure = (value: unknown) => (typeof value === 'string' ? value.trim().length : 0)

/** 한도를 넘겼으면 쓰는 중에도 '12자를 줄여 주세요.' */
const overText = (length: number, limit: number | undefined) => (limit && length > limit ? `${(length - limit).toLocaleString()}자를 줄여 주세요.` : null)

function Count({ id, length, limit }: { id: string; length: number; limit: number }) {
  return (
    <span id={id} className={`${s.count} ${length > limit ? s.countOver : ''}`}>
      {length.toLocaleString()} / {limit.toLocaleString()}자
    </span>
  )
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & FieldBase & {
    /** 글자 수 한도 (넘으면 숫자가 빨갛게, 몇 자를 줄일지 알린다. 입력을 막지는 않는다) */
    limit?: number
    /** 칸 안 오른쪽의 단위 ('기' · '자' · '점') */
    unit?: string
  }

/** 한 줄 입력. type 은 text · email · url · search · password · number … */
export const TextField = forwardRef<HTMLInputElement, InputProps>(function TextField({ label, help, error: given, required, optional, hideLabel, className, limit, unit, id, 'aria-describedby': extraDesc, ...input }, ref) {
  const auto = useId()
  const i = ids(id ?? auto)
  const length = measure(input.value)
  const error = given || overText(length, limit)
  const box = (
    <input
      {...input}
      ref={ref}
      id={i.input}
      className={s.input}
      required={required}
      aria-invalid={error ? true : input['aria-invalid']}
      aria-describedby={describedBy(i, help, error, !!limit, extraDesc)}
    />
  )
  return (
    <div className={`${s.field} ${className ?? ''}`}>
      <Label htmlFor={i.input} label={label} optional={optional} hide={hideLabel} />
      {unit ? (
        <span className={s.withUnit}>
          {box}
          <span className={s.unit}>{unit}</span>
        </span>
      ) : (
        box
      )}
      <FieldText i={i} help={help} error={error} count={limit ? <Count id={i.count} length={length} limit={limit} /> : undefined} />
    </div>
  )
})

type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> & FieldBase & { limit?: number }

/** 여러 줄 입력 (후기 200자, 게시글 내용 …) */
export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea({ label, help, error: given, required, optional, hideLabel, className, limit, id, 'aria-describedby': extraDesc, ...input }, ref) {
  const auto = useId()
  const i = ids(id ?? auto)
  const length = measure(input.value)
  const error = given || overText(length, limit)
  return (
    <div className={`${s.field} ${className ?? ''}`}>
      <Label htmlFor={i.input} label={label} optional={optional} hide={hideLabel} />
      <textarea
        {...input}
        ref={ref}
        id={i.input}
        className={s.input}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(i, help, error, !!limit, extraDesc)}
      />
      <FieldText i={i} help={help} error={error} count={limit ? <Count id={i.count} length={length} limit={limit} /> : undefined} />
    </div>
  )
})

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'> &
  FieldBase & {
    options: readonly SelectOption[]
    /** 아무것도 고르지 않은 첫 줄 ('기수 선택') */
    placeholder?: string
  }

/** 고르기 (기수 · 관리 유형 · 정렬 …) */
export const SelectField = forwardRef<HTMLSelectElement, SelectProps>(function SelectField({ label, help, error, required, optional, hideLabel, className, options, placeholder, id, 'aria-describedby': extraDesc, ...select }, ref) {
  const auto = useId()
  const i = ids(id ?? auto)
  return (
    <div className={`${s.field} ${className ?? ''}`}>
      <Label htmlFor={i.input} label={label} optional={optional} hide={hideLabel} />
      <select {...select} ref={ref} id={i.input} className={s.input} required={required} aria-invalid={error ? true : undefined} aria-describedby={describedBy(i, help, error, false, extraDesc)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldText i={i} help={help} error={error} />
    </div>
  )
})

type DateTimeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'type' | 'step'> &
  FieldBase & {
    /** date: 'YYYY-MM-DD' · time: 'HH:mm' · datetime-local: 'YYYY-MM-DDTHH:mm' (모두 한국 시간으로 읽고 쓴다) */
    kind?: 'date' | 'time' | 'datetime-local'
    /** 시각 단위 (면접 일정은 10분, API-RCT-021) */
    stepMinutes?: number
  }

/** 날짜 · 시각 (브라우저 기본 고르기 창). 값은 한국 시간 기준 문자열 */
export const DateTimeField = forwardRef<HTMLInputElement, DateTimeProps>(function DateTimeField({ label, help, error, required, optional, hideLabel, className, kind = 'date', stepMinutes, id, 'aria-describedby': extraDesc, ...input }, ref) {
  const auto = useId()
  const i = ids(id ?? auto)
  return (
    <div className={`${s.field} ${className ?? ''}`}>
      <Label htmlFor={i.input} label={label} optional={optional} hide={hideLabel} />
      <input
        {...input}
        ref={ref}
        id={i.input}
        type={kind}
        step={stepMinutes ? stepMinutes * 60 : undefined}
        className={`${s.input} num`}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(i, help, error, false, extraDesc)}
      />
      <FieldText i={i} help={help} error={error} />
    </div>
  )
})

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & {
  label: ReactNode
  description?: ReactNode
  /** 표 안처럼 좁은 곳: 누르는 높이 32 */
  compact?: boolean
  className?: string
}

/** 체크 하나 ('공개' · '다시 산정' · '새 이메일로 초대 메일 다시 보내기') */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, description, compact, className, id, ...input }, ref) {
  const auto = useId()
  const inputId = id ?? auto
  return (
    <label htmlFor={inputId} className={`${s.check} ${compact ? s.compact : ''} ${className ?? ''}`}>
      <input {...input} ref={ref} id={inputId} type="checkbox" aria-describedby={description ? `${inputId}-desc` : input['aria-describedby']} />
      <span>
        {label}
        {description && (
          <span id={`${inputId}-desc`} className={s.checkDesc}>
            {description}
          </span>
        )}
      </span>
    </label>
  )
})

export interface RadioOption<V extends string> {
  value: V
  label: ReactNode
  description?: ReactNode
  disabled?: boolean
}

/**
 * 하나 고르기 (fieldset + legend). look 으로 모양만 바꾼다 (모두 진짜 라디오):
 * plain 줄글처럼 · cards 나란한 칸 (분류 · 관리 유형, columns 칸씩) · chips 짧은 칩 (기수)
 */
export function RadioGroup<V extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  help,
  error,
  required,
  direction = 'row',
  look = 'plain',
  columns = 2,
  className,
}: {
  legend: ReactNode
  name: string
  options: readonly RadioOption<V>[]
  value: V | null
  onChange: (value: V) => void
  help?: ReactNode
  error?: string | null
  required?: boolean
  direction?: 'row' | 'column'
  look?: 'plain' | 'cards' | 'chips'
  /** cards: 한 줄에 몇 칸 */
  columns?: number
  className?: string
}) {
  const i = ids(useId())
  return (
    <fieldset
      role="radiogroup"
      className={`${s.fieldset} ${s.field} ${className ?? ''}`}
      aria-labelledby={`${i.input}-legend`}
      aria-describedby={describedBy(i, help, error, false)}
      aria-invalid={error ? true : undefined}
      aria-required={required || undefined}
    >
      <legend id={`${i.input}-legend`} className={s.label}>
        {legend}
      </legend>
      <div className={look === 'cards' ? s.cards : look === 'chips' ? s.chips : `${s.options} ${direction === 'column' ? s.vertical : ''}`} style={look === 'cards' ? ({ '--cols': columns } as CSSProperties) : undefined}>
        {options.map((o) => (
          <label key={o.value} className={look === 'cards' ? s.card : look === 'chips' ? s.chip : s.check}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled} onChange={() => onChange(o.value)} />
            <span>
              {o.label}
              {o.description && <span className={s.checkDesc}>{o.description}</span>}
            </span>
          </label>
        ))}
      </div>
      <FieldText i={i} help={help} error={error} />
    </fieldset>
  )
}

/**
 * 여러 개 고르기 (fieldset + 체크박스). look: chips 짧은 칩 (파트) · list 한 줄에 하나 (채점할 질문).
 * all 을 주면 맨 앞에 '모든 파트' 같은 칩이 붙는다: 아무것도 고르지 않은 것과 같은 뜻이고, 누르면 고른 것을 비운다.
 */
export function CheckGroup<V extends string>({
  legend,
  options,
  values,
  onChange,
  help,
  error,
  disabled,
  look = 'chips',
  all,
}: {
  legend: ReactNode
  options: readonly { value: V; label: ReactNode }[]
  values: readonly V[]
  /** options 순서로 정리한 값 (options 에 없는 값은 뒤에 그대로) */
  onChange: (values: V[]) => void
  help?: ReactNode
  error?: string | null
  disabled?: boolean
  look?: 'chips' | 'list'
  all?: string
}) {
  const i = ids(useId())
  const toggle = (value: V, on: boolean) => {
    const next = on ? [...values, value] : values.filter((v) => v !== value)
    const known = options.map((o) => o.value)
    onChange([...known.filter((v) => next.includes(v)), ...next.filter((v) => !known.includes(v))])
  }
  const item = look === 'chips' ? s.chip : s.check
  return (
    <fieldset className={`${s.fieldset} ${s.field}`} aria-describedby={describedBy(i, help, error, false)} aria-invalid={error ? true : undefined} disabled={disabled}>
      <legend className={s.label}>{legend}</legend>
      <div className={look === 'chips' ? s.chips : s.checkList}>
        {all && (
          <label className={item}>
            <input type="checkbox" checked={values.length === 0} onChange={() => onChange([])} />
            <span>{all}</span>
          </label>
        )}
        {options.map((o) => (
          <label key={o.value} className={item}>
            <input type="checkbox" checked={values.includes(o.value)} onChange={(e) => toggle(o.value, e.target.checked)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      <FieldText i={i} help={help} error={error} />
    </fieldset>
  )
}
