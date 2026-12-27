import type { Recruitment } from '../data/recruit/rounds'
import { SelectField } from '../ui'
import { useRoundLabel } from './useRound'
import s from './setup.module.css'

/** 화면 맨 위 회차 고르기 */
export function RoundPicker({ rounds, current, onSelect }: { rounds: readonly Recruitment[]; current: Recruitment | null; onSelect: (rid: string) => void }) {
  const label = useRoundLabel()
  if (!current) return null
  return <SelectField label="모집 회차" hideLabel className={s.roundPicker} options={rounds.map((r) => ({ value: r.rid, label: label(r) }))} value={current.rid} onChange={(e) => onSelect(e.target.value)} />
}
