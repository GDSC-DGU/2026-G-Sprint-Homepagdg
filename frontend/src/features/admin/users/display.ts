import type { Role } from '../data/common/types'
import { INVITATION_HOURS } from '../data/users/rules'
import type { UserRow } from '../data/users/types'
import { objectParticle, type ConfirmText } from '../ui'

/** 화면 글자 모음 (사용자). 부품이 아닌 것만: 부품 파일은 부품만 내보낸다 (oxlint only-export-components) */

/** '권한 안내'에 펼쳐지는 설명 (F-AUTH-007). 규칙은 data/permissions.ts */
export const ROLE_GUIDE: Record<Role, string> = {
  ADMIN: '관리자 화면의 모든 기능을 사용할 수 있습니다. 활성 상태인 운영진이 한 명 이상 있어야 합니다.',
  GENERAL: '로그인해 글과 댓글을 쓸 수 있습니다. 관리자 화면에는 접근할 수 없습니다.',
}

/** 추가 · 수정 판에서 유형을 고를 때 (기본 일반 회원) */
export const ROLE_CHOICES: readonly { value: Role; label: string; description: string }[] = [
  { value: 'GENERAL', label: '일반 회원', description: '글과 댓글을 쓸 수 있습니다.' },
  { value: 'ADMIN', label: '운영진', description: '관리자 화면도 사용할 수 있습니다.' },
]

/** 초대 링크를 쓸 수 있는 동안 */
export const LINK_LIFE = `링크는 ${INVITATION_HOURS}시간 동안 한 번만 사용할 수 있습니다.`

/** 메일을 보내지 못한 주소 칸의 안내 */
export const MAIL_FAILED = '이 주소로 초대 메일을 보내지 못했습니다. 이메일 주소를 확인해 주세요.'

/** '김민준을' · '3명을' */
const whom = (users: readonly Pick<UserRow, 'name'>[]) => (users.length === 1 ? `${users[0].name}${objectParticle(users[0].name)}` : `${users.length}명을`)

/** 비활성화 · 다시 활성화 확인 (F-AUTH-008 4, API-AUTH-012). 여러 명이면 이름을 같이 보여 준다 */
export function statusConfirm(users: readonly Pick<UserRow, 'name'>[], isActive: boolean): ConfirmText {
  const many = users.length > 1
  const verb = isActive ? '다시 활성화' : '비활성화'
  return {
    title: `${whom(users)} ${verb}할까요?`,
    body: isActive ? '다시 로그인할 수 있고, 예정된 개인정보 삭제도 취소됩니다.' : '바로 로그아웃되고, 더 이상 로그인할 수 없습니다. 1년 안에 다시 활성화하지 않으면 개인정보를 자동으로 삭제합니다.',
    items: many ? users.map((u) => u.name) : undefined,
    unit: '명',
    confirmLabel: `${many ? `${users.length}명 ` : ''}${verb}하기`,
    tone: isActive ? 'default' : 'danger',
  }
}
/** '4기'. 기수가 비어 있는 계정이면 null */
export const cohortText = (u: Pick<UserRow, 'cohort'>) => (u.cohort === null ? null : `${u.cohort}기`)
/** '3명을 비활성화했습니다.' */
export const statusDone = (users: readonly Pick<UserRow, 'name'>[], isActive: boolean) => `${whom(users)} ${isActive ? '다시 활성화' : '비활성화'}했습니다.`

/** Google 연결 해제 확인 (P-AMB-04, API-AUTH-007). 해제하면 새 초대 메일이 바로 나가므로 받는 주소를 보여 준다 */
export function unlinkConfirm(user: Pick<UserRow, 'name' | 'email' | 'googleEmail'>, isMe: boolean): ConfirmText {
  return {
    title: `${user.name}의 Google 연결을 해제할까요?`,
    body: `${isMe ? '지금 사용 중인 내 계정이 바로 로그아웃되고' : '바로 로그아웃되고'}, 이 Google 계정으로는 로그인할 수 없습니다. 다른 계정을 연결할 초대 메일을 새로 보냅니다.`,
    facts: [
      ['연결된 계정', user.googleEmail],
      ['받는 주소', user.email],
    ],
    confirmLabel: '연결 해제하고 초대 메일 보내기',
    tone: 'danger',
  }
}

/**
 * 고른 사용자에게 한꺼번에 할 수 있는 일 (API-AUTH-012 는 하나라도 안 되면 전체를 처리하지 않는다).
 * 내 계정을 뺄 수밖에 없어 활성 운영진은 늘 한 명 이상 남는다 (F-AUTH-007 5).
 */
export function bulkPlan(users: readonly Pick<UserRow, 'userId' | 'isActive'>[], meId: string): { isActive: boolean; blocked?: string } {
  if (users.every((u) => !u.isActive)) return { isActive: true }
  if (users.some((u) => !u.isActive)) return { isActive: false, blocked: '활성 사용자와 비활성 사용자를 함께 선택했습니다. 한쪽만 선택해 주세요.' }
  if (users.some((u) => u.userId === meId)) return { isActive: false, blocked: '내 계정은 비활성화할 수 없습니다.' }
  return { isActive: false }
}
