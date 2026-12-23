import { sampleOnly } from '../../sample'
import { INVITATION_HOURS } from './rules'
import type { AdminUser, InvitationState } from './types'

/**
 * 초대 메일 흉내 (F-AUTH-003). 실제로 보내지 않는다. 결과만 정해서 돌려준다:
 * 주소의 @ 앞이 'bounce' 로 시작하면 발송 실패 (실패 안내 · [초대 메일 재발송] 흐름을 볼 수 있게, 예: bounce01@example.com).
 */
export function simulateInvitationMail(to: string): boolean {
  return !/^bounce/i.test(to.trim())
}

/** 새 초대 링크를 보낼 때 사용자에게 남는 값: 이전 링크는 무효, 새 링크는 72시간 (F-AUTH-003 1) */
export function newInvitation(now: number, sent: boolean): InvitationState {
  return {
    sentAt: new Date(now).toISOString(),
    expiresAt: new Date(now + INVITATION_HOURS * 3_600_000).toISOString(),
    mailFailed: !sent,
  }
}

export interface InvitationMailContent {
  subject: string
  /** 본문 줄 */
  lines: string[]
}

/** 초대 메일 내용 (추가한 뒤 '메일 내용 보기'). 메일은 서버가 쓰므로 서버에 붙일 때 그 문구와 맞춘다 */
export function invitationMailContent(user: Pick<AdminUser, 'name'>): InvitationMailContent {
  return {
    subject: `[GDGoC DGU] Google 계정을 연결해 주세요${sampleOnly(' (예시 메일)')}`,
    lines: [
      `${user.name}님, 안녕하세요.`,
      'GDGoC DGU 홈페이지에 로그인할 때 사용할 Google 계정을 연결해 주세요.',
      `링크는 ${INVITATION_HOURS}시간 동안 한 번만 사용할 수 있습니다. 학교 계정이 아니어도 연결할 수 있습니다.`,
    ],
  }
}
