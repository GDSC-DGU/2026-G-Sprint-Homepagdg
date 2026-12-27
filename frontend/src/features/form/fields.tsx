import type { ComponentProps, ReactNode } from 'react'
import s from './fields.module.css'

/**
 * 입력 화면이 같이 쓰는 조각 (지원서 · 모집 글 쓰기). 모양은 fields.module.css.
 */

/** 오류 한 줄: 무엇을 어떻게 고칠지. 색만으로 알리지 않게 그림을 붙인다 */
export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <span className={s.error}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
        <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{children}</span>
    </span>
  )
}

/** 이름표 옆 '(선택)' */
export function Optional() {
  return <span className={s.optional}>(선택)</span>
}

export interface ChoiceOption {
  value: string
  label: string
  desc?: string
}

/**
 * 크게 누르는 선택지. 하나 고르기는 동그라미(radio), 여러 개는 네모(checkbox). 실제 input 을 써서 화살표 키로도 고른다.
 * 첫 input 의 id 가 이 묶음의 id 다 (오류 목록에서 여기로 초점이 온다).
 */
export function Choices({ id, labelId, options, value, multi = false, error, required, onChange }: { id: string; labelId: string; options: readonly ChoiceOption[]; value: string | readonly string[]; multi?: boolean; error?: string | null; required: boolean; onChange: (value: string) => void }) {
  return (
    <>
      <div className={s.choices} role={multi ? 'group' : 'radiogroup'} aria-labelledby={labelId} aria-describedby={error ? `${id}-desc` : undefined} aria-required={multi ? undefined : required}>
        {options.map((o, i) => (
          <label key={o.value} className={s.choice} data-error={error ? '' : undefined}>
            <span className={s.choiceText}>
              <b>{o.label}</b>
              {o.desc && <span>{o.desc}</span>}
            </span>
            <input id={i === 0 ? id : undefined} type={multi ? 'checkbox' : 'radio'} name={id} value={o.value} checked={multi ? value.includes(o.value) : value === o.value} aria-invalid={error ? true : undefined} onChange={() => onChange(o.value)} />
            <span className={s.mark} data-square={multi || undefined} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" focusable="false">
                <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-desc`} className={s.below}>
          <ErrorText>{error}</ErrorText>
        </p>
      )}
    </>
  )
}

/** 고르는 칸. 폰에서도 그 기기의 고르기 창이 열리게 실제 select 를 쓴다. small 은 목록 위 필터 (높이 48) */
export function Select({ small = false, className = '', ...rest }: ComponentProps<'select'> & { small?: boolean }) {
  return (
    <span className={`${s.select} ${className}`} data-small={small || undefined}>
      <select {...rest} className={s.input} />
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
        <path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

/** 체크 칸 한 줄 (동의) */
export function Check({ id, checked, onChange, error = false, big = false, children }: { id: string; checked: boolean; onChange: (on: boolean) => void; error?: boolean; big?: boolean; children: ReactNode }) {
  return (
    <label className={s.check} data-big={big || undefined} data-error={error || undefined}>
      <input id={id} type="checkbox" checked={checked} aria-invalid={error || undefined} aria-describedby={error ? 'consents-desc' : undefined} onChange={(e) => onChange(e.target.checked)} />
      <span className={s.mark} data-square="" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" focusable="false">
          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>{children}</span>
    </label>
  )
}
