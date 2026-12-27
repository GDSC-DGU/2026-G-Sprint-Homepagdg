import { useRef, useState } from 'react'
import { useAction } from '../boards/useAction'
import { errorMessage } from '../data/common/errors'
import { REGISTER_STATUS_LABEL, type ApplicationRow, type RegisterResponse, type RegisterStatus } from '../data/recruit/applications'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_APPLICANTS_LIVE, sampleOnly } from '../sample'
import { adminPath } from '../screens'
import { Button, ButtonLink, Callout, Dialog, StatusBadge, formatNumber, type BadgeTone } from '../ui'
import s from './applicants.module.css'

const TONE: Record<RegisterStatus, BadgeTone> = { CREATED: 'success', ALREADY_MEMBER: 'muted', INVITATION_FAILED: 'warning', FAILED: 'danger' }

/**
 * 최종 합격자 회원 등록 (P-ARC-09, F-RCT-010, API-RCT-027): 최종 합격자 모두를 그 기수의 일반 회원으로 만들고 Google 계정 연결 초대 메일을 보낸다.
 * 같은 학번이나 이메일의 회원이 있으면 건너뛰므로 다시 눌러도 안전하다. 초대 메일이 실패한 사람은 사용자 화면에서 다시 보낸다.
 */
export function RegisterDialog({ rid, cohort, people, onClose, onMail, onSaved }: { rid: string; cohort: number; people: readonly ApplicationRow[]; onClose: () => void; onMail: () => void; onSaved: () => Promise<unknown> }) {
  const repos = useAdminRepos()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [result, setResult] = useState<RegisterResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const run = useAction(async () => {
    const r = await repos.recruit.registerMembers(rid, 'ALL_FINAL_PASS')
    await onSaved()
    return r
  })

  const submit = async () => {
    setError(null)
    try {
      setResult(await run.run())
      requestAnimationFrame(() => closeRef.current?.focus())
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  const c = result?.counts
  const added = c ? c.created + c.invitationFailed : 0
  const statusOf = (aid: string) => result?.items.find((i) => i.aid === aid)
  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={!c ? '최종 합격자를 회원으로 등록할까요?' : added ? `${formatNumber(added)}명을 회원으로 등록했습니다` : c.failed ? '회원으로 등록하지 못했습니다' : '이미 모두 회원입니다'}
      description={
        !c
          ? `${cohort}기 일반 회원으로 등록하고 Google 계정 연결 초대 메일을 보냅니다. 이미 등록된 회원은 제외됩니다.${ADMIN_APPLICANTS_LIVE ? '' : sampleOnly(' 예시 화면이라 실제로 메일을 보내지는 않습니다.')}`
          : [c.alreadyMember > 0 && added > 0 && `${c.alreadyMember}명은 이미 회원이라 제외했습니다.`, c.failed === 0 && '이제 최종 결과 메일을 보낼 수 있습니다.'].filter(Boolean).join(' ') || undefined
      }
      initialFocus={closeRef}
      footer={
        <>
          <Button ref={closeRef} variant="ghost" disabled={run.pending} onClick={onClose}>
            닫기
          </Button>
          {c && c.failed === 0 ? (
            <Button onClick={onMail}>최종 결과 메일 보내기</Button>
          ) : (
            <Button busy={run.pending} onClick={() => void submit()}>
              {c ? '다시 등록하기' : `${formatNumber(people.length)}명 회원으로 등록하기`}
            </Button>
          )}
        </>
      }
    >
      <div className={s.stack}>
        {error && <Callout tone="danger">{error}</Callout>}
        {!!c?.invitationFailed && (
          <div className={s.callRow}>
            <p>{c.invitationFailed}명에게 초대 메일을 보내지 못했습니다. 사용자 화면에서 다시 보내 주세요.</p>
            <ButtonLink variant="secondary" size="xs" to={`${adminPath.users}?link=pending`}>
              사용자 보기
            </ButtonLink>
          </div>
        )}
        <ul className={s.people} data-cols="">
          {people.map((p) => {
            const r = statusOf(p.aid)
            return (
              <li key={p.aid}>
                <b>{p.name}</b>
                <span>{p.maskedStudentId}</span>
                <span>{r?.status === 'FAILED' && r.reason ? r.reason : p.major}</span>
                {r && <StatusBadge tone={TONE[r.status]}>{REGISTER_STATUS_LABEL[r.status]}</StatusBadge>}
              </li>
            )
          })}
        </ul>
      </div>
    </Dialog>
  )
}
