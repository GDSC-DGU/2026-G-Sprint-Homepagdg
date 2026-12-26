import { useEffect, useRef } from 'react'
import s from './chips.module.css'

export interface ChipOption<T extends string> {
  value: T
  label: string
}

/**
 * 하나를 고르는 칩 묶음 (2026-12-23 새 디자인). 고른 것만 검정. label 은 화면 읽기 프로그램용 묶음 이름.
 * scroll 이면 폰에서 줄을 바꾸지 않고 옆으로 민다 (목록 위에 놓여 높이를 아껴야 할 때). 고른 칩이 가려져 있으면 보이는 자리로 민다.
 */
export function Chips<T extends string>({ label, options, value, scroll = false, onChange }: { label: string; options: readonly ChipOption<T>[]; value: T; scroll?: boolean; onChange: (value: T) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = ref.current
    const on = scroll && row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!row || !on || row.scrollWidth <= row.clientWidth) return
    const left = on.offsetLeft - row.offsetLeft
    if (left < row.scrollLeft || left + on.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = left - (row.clientWidth - on.offsetWidth) / 2
  }, [scroll, value])
  return (
    <div ref={ref} role="group" aria-label={label} className={s.chips} data-scroll={scroll || undefined}>
      {options.map((o) => (
        <button key={o.value} type="button" className={s.chip} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
