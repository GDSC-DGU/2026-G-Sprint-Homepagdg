import { useRef, useState } from 'react'
import { isEmail } from '@/features/apply/data/rules'
import { useAction } from '../boards/useAction'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import type { ApplicationDetail } from '../data/recruit/applications'
import { useAdminRepos } from '../data/useAdminData'
import { Button, Dialog, TextField, focusFirstInvalid } from '../ui'

/** 지원자 이메일 수정 (API-RCT-032). 같은 회차의 다른 지원자가 쓰는 주소면 서버가 막는다. 바꾼 기록은 가린 주소로 이력에 남는다 */
export function EmailDialog({ a, onClose, onSaved }: { a: ApplicationDetail; onClose: () => void; onSaved: () => Promise<void> }) {
  const repos = useAdminRepos()
  const bodyRef = useRef<HTMLDivElement>(null)
  const [email, setEmail] = useState(a.applicant.email)
  const [error, setError] = useState<string | undefined>()
  const run = useAction(async () => {
    await repos.recruit.updateApplicantEmail(a.aid, email.trim())
    await onSaved()
  })

  const fail = (message: string) => {
    setError(message)
    requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
  }
  const submit = async () => {
    if (!isEmail(email.trim())) return fail('이메일 형식을 확인해 주세요. 예: name@example.com')
    if (email.trim().toLowerCase() === a.applicant.email.toLowerCase()) return fail('현재 이메일과 같습니다. 새 이메일을 입력해 주세요.')
    try {
      await run.run()
    } catch (e) {
      fail(isAdminRepoError(e) && e.fields?.email ? e.fields.email : errorMessage(e))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title="이메일 수정"
      description="다음 결과 메일부터 새 주소로 보냅니다."
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="ghost" disabled={run.pending} onClick={onClose}>
            닫기
          </Button>
          <Button type="submit" busy={run.pending}>
            이메일 수정하기
          </Button>
        </>
      }
    >
      <div ref={bodyRef}>
        <TextField
          label="새 이메일"
          type="email"
          required
          autoComplete="off"
          value={email}
          error={error}
          help={`현재 이메일: ${a.applicant.email}`}
          onChange={(e) => {
            setEmail(e.target.value)
            setError(undefined)
          }}
        />
      </div>
    </Dialog>
  )
}
