import { useState } from 'react'
import { errorMessage, useAdminRepos } from '../data'
import { RESULT_LABEL, stageResultLabel, STAGE_LABEL, type ApplicationRow, type ResultChangeResponse, type Stage, type StageResult } from '../data/recruit/applications'
import { Dialog, RadioGroup } from '../ui'
import { Button, DialogError } from './badges'
import { useAction } from './hooks'
import s from './recruit.module.css'

const RESULTS: readonly StageResult[] = ['PASS', 'FAIL', 'PENDING']

/**
 * 결과 일괄 변경 (F-RCT-006, API-RCT-019): 지금 보는 전형의 결과를 고른 지원자에게 한 번에.
 * 결과 메일을 이미 보낸 지원자(결과 고정)는 먼저 빼서 보여 주고, 서버가 다시 확인한 제외 사유는 끝난 뒤 알린다.
 */
export function BulkResultDialog({ open, rid, stage, rows, onClose, onDone }: { open: boolean; rid: string; stage: Stage; rows: ApplicationRow[]; onClose: () => void; onDone: (r: ResultChangeResponse, result: StageResult) => void }) {
  const repos = useAdminRepos()
  const [result, setResult] = useState<StageResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const apply = useAction((r: StageResult) =>
    repos.recruit.changeResults(
      rid,
      stage,
      rows.filter((x) => !x.resultFixed).map((x) => ({ aid: x.aid, result: r })),
    ),
  )
  const fixed = rows.filter((x) => x.resultFixed)
  const target = rows.length - fixed.length

  const submit = async () => {
    if (!result) return setError('바꿀 결과를 골라 주세요.')
    setError(null)
    try {
      onDone(await apply.run(result), result)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title={`${STAGE_LABEL[stage]} 결과 일괄 변경`}
      description={`선택한 지원자 ${rows.length}명의 ${STAGE_LABEL[stage]} 결과를 한 번에 바꿉니다. 바꾼 운영진 · 시각 · 이전 결과가 이력에 남습니다.`}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={apply.pending}>
            취소
          </Button>
          <Button type="submit" busy={apply.pending} disabledReason={!result ? '바꿀 결과를 골라 주세요.' : target === 0 ? '바꿀 수 있는 지원자가 없습니다.' : undefined}>
            {`${target}명 변경`}
          </Button>
        </>
      }
    >
      <RadioGroup<StageResult>
        legend="바꿀 결과"
        name="bulk-result"
        direction="column"
        options={RESULTS.map((r) => ({ value: r, label: r === 'PENDING' ? RESULT_LABEL.PENDING : stageResultLabel(stage, r) }))}
        value={result}
        onChange={(r) => {
          setResult(r)
          setError(null)
        }}
      />
      <div className={s.planBox} aria-live="polite">
        <p className={s.planLine}>
          적용 <strong className="num">{target}</strong>명 · 적용되지 않음 <strong className="num">{fixed.length}</strong>명
        </p>
        {fixed.length > 0 && (
          <ul className={s.planList}>
            {fixed.map((x) => (
              <li key={x.aid}>
                {x.name} <span className={s.muted}>· 결과 메일 발송 완료 (결과 고정)</span>
              </li>
            ))}
          </ul>
        )}
        {stage === 'DOCUMENT' && result && result !== 'PASS' && <p className={s.muted}>서류 합격이 아닌 결과로 바뀌면 면접 결과 · 면접 일정도 비웁니다.</p>}
      </div>
      <DialogError message={error} />
    </Dialog>
  )
}
