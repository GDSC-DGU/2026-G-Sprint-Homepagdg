import type { UserRow } from '../data/users/types'
import { StatusBadge } from '../ui'
import s from './users.module.css'

/** Google 계정 (F-AUTH-003): 연결됨 + 연결한 Google 이메일 / 연결 대기 (초대 링크를 보냈고 아직 연결하지 않음) */
export function GoogleLinkBadge({ row }: { row: Pick<UserRow, 'googleConnected' | 'googleEmail'> }) {
  if (!row.googleConnected) return <StatusBadge tone="pending">연결 대기</StatusBadge>
  return (
    <span className={s.badges}>
      <StatusBadge tone="success">연결됨</StatusBadge>
      {row.googleEmail && <span className={s.sub}>{row.googleEmail}</span>}
    </span>
  )
}

/** 상태 (F-AUTH-008 4): 활성 / 비활성 */
export function ActiveBadge({ isActive }: { isActive: boolean }) {
  return isActive ? <StatusBadge tone="success">활성</StatusBadge> : <StatusBadge tone="muted">비활성</StatusBadge>
}
