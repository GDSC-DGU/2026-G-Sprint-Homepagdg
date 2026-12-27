import { useId, type ReactNode } from 'react'
import s from './controls.module.css'

/**
 * 켜고 끄는 스위치 (role=switch). 누르는 즉시 바뀌는 설정에 쓴다 (목록 줄의 공개 여부).
 * 켜짐은 색 + 손잡이 위치 + 글자로 (색만으로 뜻을 전하지 않게). 누르는 자리 44px.
 *   <Switch checked={p.isPublic} label={`${p.title} 공개`} onText="공개" offText="비공개" busy={busy} onChange={toggle} />
 */
export function Switch({ checked, label, onText, offText, busy, onChange }: { checked: boolean; label: string; onText: string; offText: string; busy?: boolean; onChange: (next: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} aria-busy={busy || undefined} className={s.switch} disabled={busy} onClick={() => onChange(!checked)}>
      <span className={s.switchTrack} aria-hidden="true" />
      <span className={s.switchText}>{checked ? onText : offText}</span>
    </button>
  )
}

/** 폼 안의 스위치 한 줄: 왼쪽 이름과 설명, 오른쪽 스위치. 저장할 때 함께 적용된다 */
export function SwitchRow({ label, description, checked, onChange }: { label: string; description?: ReactNode; checked: boolean; onChange: (next: boolean) => void }) {
  const id = useId()
  return (
    <div className={s.switchRow}>
      <div>
        <p id={`${id}-label`} className={s.label}>
          {label}
        </p>
        {description && (
          <p id={`${id}-desc`} className={s.help}>
            {description}
          </p>
        )}
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-label`} aria-describedby={description ? `${id}-desc` : undefined} className={s.switch} onClick={() => onChange(!checked)}>
        <span className={s.switchTrack} aria-hidden="true" />
      </button>
    </div>
  )
}
