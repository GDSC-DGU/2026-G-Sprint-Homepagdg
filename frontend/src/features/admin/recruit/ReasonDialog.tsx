import { useRef, useState } from 'react'
import { useAction } from '../boards/useAction'
import { errorMessage } from '../data/common/errors'
import { Button, Callout, Dialog, TextArea, focusFirstInvalid } from '../ui'

/** 사유를 적어야 하는 일: 결과 확정 해제 (API-RCT-020) · 지원서 삭제 (API-RCT-033). 사유는 처리 이력에 남는다. limit 은 서버의 글자 수 제한 */
export function ReasonDialog({ title, description, label, help, placeholder, empty, confirmLabel, limit, danger, onClose, onSubmit }: { title: string; description: string; label: string; help: string; placeholder: string; empty: string; confirmLabel: string; limit?: number; danger?: boolean; onClose: () => void; onSubmit: (reason: string) => Promise<void> }) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = useAction(onSubmit)

  const submit = async () => {
    setError(null)
    const over = limit !== undefined && reason.length > limit
    if (!reason.trim() || over) {
      setMissing(!over)
      requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
      return
    }
    try {
      await run.run(reason.trim())
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={title}
      description={description}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="ghost" disabled={run.pending} onClick={onClose}>
            닫기
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={run.pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div ref={bodyRef}>
        {error && <Callout tone="danger">{error}</Callout>}
        <TextArea
          label={label}
          required
          rows={3}
          limit={limit}
          value={reason}
          error={missing ? empty : undefined}
          help={help}
          placeholder={placeholder}
          onChange={(e) => {
            setReason(e.target.value)
            setMissing(false)
          }}
        />
      </div>
    </Dialog>
  )
}
