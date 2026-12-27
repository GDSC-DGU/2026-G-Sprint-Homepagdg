import { RESULT_LABEL, type StageResult } from '../data/recruit/applications'
import { IconCheck } from '../ui/icons'
import s from './applicants.module.css'

const RESULTS: readonly StageResult[] = ['PENDING', 'PASS', 'FAIL']

/** 미정 · 합격 · 불합격. 누르면 바로 저장하므로 라디오(화살표로 옮기면 바뀜)가 아니라 버튼 묶음 */
export function ResultPick({ label, value, busy, locked, onPick }: { label: string; value: StageResult; busy: boolean; locked: boolean; onPick: (next: StageResult) => void }) {
  return (
    <div className={s.picks} role="group" aria-label={label} aria-busy={busy || undefined}>
      {RESULTS.map((r) => (
        <button key={r} type="button" className={s.pick} aria-pressed={r === value} disabled={locked} onClick={() => !busy && r !== value && onPick(r)}>
          {r === value && <IconCheck />}
          {RESULT_LABEL[r]}
        </button>
      ))}
    </div>
  )
}
