import { useState } from 'react'
import { errorMessage, useAdminRepos } from '../data'
import { ROLE_LABEL } from '../data/common/types'
import { INVITATION_HOURS } from '../data/users/rules'
import type { UserRow } from '../data/users/types'
import { ConfirmDialog, objectParticle } from '../ui'
import { IconErrorMark } from '../ui/icons'
import { mailFailedHint } from './display'
import s from './users.module.css'

/** 팝업이 끝나며 목록에 알릴 것 (토스트 + 초점 지키기) */
export interface ActionDone {
  message: string
  tone: 'success' | 'error'
  userId: string
}

function InlineError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p className={s.inlineError} role="alert">
      <IconErrorMark />
      <span>{message}</span>
    </p>
  )
}

/**
 * Google 계정 연결 해제 확인 (P-AMB-04, F-AUTH-003 6 · API-AUTH-007).
 * 해제하면 그 사람의 로그인이 바로 해제되고 연결 대기로 돌아가며, 새 초대 링크를 보낸다 (휴대폰 · 계정을 바꾼 경우).
 */
export function UnlinkDialog({ user, open, onClose, onDone }: { user: UserRow; open: boolean; onClose: () => void; onDone: (d: ActionDone) => void }) {
  const repos = useAdminRepos()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await repos.users.unlinkGoogle(user.userId)
      const what = `${user.name}의 Google 계정 연결을 해제했습니다.`
      onDone(
        r.invitationEmailSent
          ? { message: `${what} ${user.email} 주소로 새 초대 메일을 보냈습니다.`, tone: 'success', userId: user.userId }
          : { message: `${what} 하지만 초대 메일을 보내지 못했습니다. ${mailFailedHint}`, tone: 'error', userId: user.userId },
      )
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <ConfirmDialog
      open={open}
      title={`${user.name}의 Google 계정 연결을 해제할까요?`}
      body={`연결된 Google 계정으로는 더 이상 로그인할 수 없고, 지금 로그인도 해제됩니다. ${user.email} 주소로 새 초대 링크(${INVITATION_HOURS}시간 · 1회용)를 보내 다른 Google 계정을 연결할 수 있게 합니다.`}
      confirmLabel="연결 해제"
      tone="danger"
      busy={busy}
      onConfirm={() => void run()}
      onCancel={onClose}
    >
      <InlineError message={error} />
      <dl className={s.facts}>
        <div>
          <dt>대상</dt>
          <dd>
            {user.name} <span className="num">({user.maskedStudentId})</span> · {ROLE_LABEL[user.role]}
          </dd>
        </div>
        <div>
          <dt>연결된 계정</dt>
          <dd>{user.googleEmail}</dd>
        </div>
      </dl>
    </ConfirmDialog>
  )
}

/**
 * 선택 비활성화 · 재활성화 확인 (F-AUTH-008 4, API-AUTH-012). 화면이 미리 막고(자기 자신 · 마지막 활성 운영진 · 이미 그 상태),
 * 서버도 하나라도 조건에 안 맞으면 전체를 처리하지 않는다.
 */
export function StatusDialog({ users, isActive, open, onClose, onDone }: { users: UserRow[]; isActive: boolean; open: boolean; onClose: () => void; onDone: (changed: number) => void }) {
  const repos = useAdminRepos()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      await repos.users.setActive(
        users.map((u) => u.userId),
        isActive,
      )
      onDone(users.length)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const n = users.length
  const verb = isActive ? '재활성화' : '비활성화'
  return (
    <ConfirmDialog
      open={open}
      title={n === 1 ? `${users[0].name}${objectParticle(users[0].name)} ${verb}할까요?` : `선택한 ${n}명을 ${verb}할까요?`}
      body={
        isActive
          ? '다시 로그인할 수 있게 되고, 개인정보 삭제 일정이 취소됩니다.'
          : '비활성 사용자는 로그인할 수 없고, 지금 로그인도 바로 해제됩니다. 계정은 지우지 않고 상태만 바꿉니다. 비활성화 후 1년이 지나면 개인정보가 자동 삭제됩니다.'
      }
      confirmLabel={n === 1 ? verb : `${n}명 ${verb}`}
      tone={isActive ? 'default' : 'danger'}
      busy={busy}
      onConfirm={() => void run()}
      onCancel={onClose}
    >
      <InlineError message={error} />
      {n > 1 && (
        <p className={s.note}>
          대상: {users.slice(0, 5).map((u) => u.name).join(', ')}
          {n > 5 ? ` 외 ${n - 5}명` : ''}
        </p>
      )}
    </ConfirmDialog>
  )
}
