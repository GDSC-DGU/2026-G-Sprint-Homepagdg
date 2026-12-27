import { actorLabel } from '../data/common/accounts'
import type { AuditStamp } from '../data/common/types'
import { formatDate } from '../ui'

/** '2026.12.20, 운영진A' */
export const changedBy = (stamp: AuditStamp) => `${formatDate(stamp.at)}, ${actorLabel(stamp.by)}`

/** '마지막 수정 2026.12.20, 운영진A' (API-OPS-002 lastModified). 기록이 없으면 빈 글자 */
export const changedText = (stamp: AuditStamp | null) => (stamp ? `마지막 수정 ${changedBy(stamp)}` : '')
