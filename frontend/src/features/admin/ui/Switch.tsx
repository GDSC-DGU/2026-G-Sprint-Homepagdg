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
