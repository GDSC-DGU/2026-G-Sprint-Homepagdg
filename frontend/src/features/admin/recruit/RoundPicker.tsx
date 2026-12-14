import type { Recruitment } from '../data/recruit/rounds'
import { SelectField } from '../ui'
import { roundLabel } from './useRound'
import s from './recruit.module.css'

/** 상단 회차 고르기 (회차가 하나면 이름만) */
export function RoundPicker({ rounds, current, onSelect, disabledReason }: { rounds: readonly Recruitment[]; current: Recruitment | null; onSelect: (rid: string) => void; disabledReason?: string }) {
  if (!current) return null
  return (
    <div className={s.roundPicker}>
      <SelectField
        label="모집 회차"
        options={rounds.map((r) => ({ value: r.rid, label: roundLabel(r) }))}
        value={current.rid}
        disabled={!!disabledReason}
        help={disabledReason}
        onChange={(e) => onSelect(e.target.value)}
      />
    </div>
  )
}
