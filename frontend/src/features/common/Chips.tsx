import s from './chips.module.css'

export interface ChipOption<T extends string> {
  value: T
  label: string
}

/** 하나를 고르는 칩 묶음 (2026-12-23 새 디자인). 고른 것만 검정. label 은 화면 읽기 프로그램용 묶음 이름 */
export function Chips<T extends string>({ label, options, value, onChange }: { label: string; options: readonly ChipOption<T>[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className={s.chips}>
      {options.map((o) => (
        <button key={o.value} type="button" className={s.chip} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
