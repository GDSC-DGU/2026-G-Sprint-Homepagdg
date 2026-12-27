import { SAMPLE_ACCOUNTS } from '@/features/teams/data/sampleSeed'
import { ADMIN_ACCOUNT_SEED, SYSTEM_ACTOR, type UserCore } from '../common/accounts'
import { seedTools, type SeedContext } from '../common/seedContext'
import type { ActorRef, IsoTime } from '../common/types'
import { contentOf, logActor } from './history'
import { INVITATION_HOURS } from './rules'
import type { AdminUser, InvitationState, UserHistoryEntry, UserLogType, UsersState } from './types'

/** seed 모양을 바꾸면 1 올린다 (4: 2026-12 새 명세 ADMIN · GENERAL · 초대 링크로 바꿈, 5: 이력 문장을 습니다체로) */
export const USERS_SEED_VERSION = 5

/** 4기 최종 합격자 일괄 등록으로 들어온 멤버 (SAMPLE_ACCOUNTS 번호) */
const JOINED_4 = [1, 2, 4, 6, 7, 8, 10, 12, 13]

type Span = { days?: number; hours?: number; minutes?: number }

/**
 * 사용자 처음 데이터.
 * 맨 앞은 공통 seed 의 운영진 4명(ADMIN_ACCOUNT_SEED, 지우지 않음) + 이 구역이 더한 운영진E · F.
 * 그 뒤에 일반 회원 15명: 공개 팀원 찾기의 작성자들(SAMPLE_ACCOUNTS, 이름 · 학번 · 기수가 같다). 이메일 memberNN@example.com.
 * 상태: Google 연결됨 · 연결 대기(링크 유효 · 만료 · 메일 실패) · 비활성. 모두 21명이라 '전체'에서 쪽 나누기(20명씩)가 보인다.
 * 이력도 최근 30일 안에 20건이 넘는다.
 */
export function createUsersSeed(ctx: SeedContext): UsersState {
  const { ago, by } = seedTools(ctx)
  const A = by('A', '').by
  const B = by('B', '').by

  const base = (u: UserCore, extra: Partial<AdminUser> = {}): AdminUser => ({
    ...u,
    invitation: null,
    deactivatedAt: null,
    department: null,
    created: by('system', ago({ days: 40 })),
    ...extra,
  })
  /** 초대 링크를 보낸 연결 대기 사용자: 보낸 시각에서 72시간 */
  const invited = (sent: Span, mailFailed = false): InvitationState => {
    const sentAt = ago(sent)
    return { sentAt, expiresAt: new Date(Date.parse(sentAt) + INVITATION_HOURS * 3_600_000).toISOString(), mailFailed }
  }

  const admins: AdminUser[] = [
    base(ADMIN_ACCOUNT_SEED[0]),
    base(ADMIN_ACCOUNT_SEED[1]),
    // 운영진C: 3일 전에 추가, 첫 링크를 열지 않아 어제 다시 보냈다
    base(ADMIN_ACCOUNT_SEED[2], { invitation: invited({ hours: 20 }), created: { by: A, at: ago({ days: 3 }) } }),
    base(ADMIN_ACCOUNT_SEED[3], { deactivatedAt: ago({ days: 20, hours: 2 }) }),
    base({ id: 'user-admin-e', name: '운영진E', studentId: '2025000005', email: 'admin-e@example.com', role: 'ADMIN', cohort: 3, isActive: true, googleEmail: 'admin-e@gmail.example.com' }, { created: { by: A, at: ago({ days: 39 }) } }),
    // 운영진F: 일반 회원으로 들어왔다가 27일 전 운영진으로 바뀜
    base({ id: 'user-admin-f', name: '운영진F', studentId: '2026000006', email: 'admin-f@example.com', role: 'ADMIN', cohort: 4, isActive: true, googleEmail: 'admin-f@gmail.example.com' }, { created: { by: A, at: ago({ days: 38, hours: 1 }) } }),
  ]

  /**
   * 일반 회원 = 공개 팀원 찾기(/teams)의 글 · 댓글 작성자(teams/data/sampleSeed.ts SAMPLE_ACCOUNTS). 이름 · 학번 · 기수가 /teams 와 같다.
   * id 는 그 계정의 userId 그대로(user-member-01 … 14, 늦게 들어온 한지우는 99): /teams 예시 글 · 댓글의 작성자 id 와 같다.
   */
  const member = (n: number, extra: Partial<AdminUser> = {}, linked = true): AdminUser => {
    const nn = String(n).padStart(2, '0')
    const a = SAMPLE_ACCOUNTS.find((x) => x.userId === `user-member-${nn}`)!
    return base({ id: a.userId, name: a.name, studentId: a.studentId, email: `member${nn}@example.com`, role: 'GENERAL', cohort: a.generation, isActive: true, googleEmail: linked ? `member${nn}@gmail.example.com` : null }, extra)
  }
  /** 4기 최종 합격자 일괄 등록 (38일 전, 운영진A) */
  const joined4 = { created: { by: A, at: ago({ days: 38 }) } }

  const members: AdminUser[] = [
    member(1, joined4),
    member(2, joined4),
    member(3),
    // 2시간 전 휴대폰을 바꿔 운영진B 가 연결 해제 → 새 링크를 아직 열지 않음
    member(4, { ...joined4, invitation: invited({ hours: 2 }) }, false),
    member(5),
    member(6, joined4),
    member(7, joined4),
    member(8, joined4),
    // 메일 주소가 틀려 초대 메일이 실패 (bounce 로 시작하는 예시 주소: 재발송해도 실패)
    member(9, { email: 'bounce09@example.com', invitation: invited({ days: 6 }, true), created: { by: B, at: ago({ days: 6 }) } }, false),
    member(10, joined4),
    member(11, { deactivatedAt: ago({ days: 2 }), isActive: false }),
    member(12, joined4),
    member(13, joined4),
    // 5일 전 연결 해제 뒤 링크가 만료됨 (72시간)
    member(14, { invitation: invited({ days: 5 }) }, false),
    // 늦게 들어온 4기: 첫 메일은 실패, 다시 보낸 링크를 아직 열지 않았다
    member(99, { invitation: invited({ hours: 20 }), created: { by: B, at: ago({ hours: 26 }) } }, false),
  ]
  const users = [...admins, ...members]
  return { users, history: seedHistory(users, ago, { A, B }) }
}

/** 변경 이력 예시 (오래된 것부터). 사용자 상태와 맞게: 연결 대기의 발송 시각, 비활성화 … */
function seedHistory(users: readonly AdminUser[], ago: (s: Span) => IsoTime, who: { A: ActorRef; B: ActorRef }): UserHistoryEntry[] {
  const { A, B } = who
  const self: ActorRef = { kind: 'self', name: '본인' }
  const m = (n: number) => `user-member-${String(n).padStart(2, '0')}`
  let seq = 0
  const entry = (at: Span, actor: ActorRef, targetId: string | null, type: UserLogType, content: string): UserHistoryEntry => {
    const t = targetId ? users.find((u) => u.id === targetId)! : null
    return {
      logId: `uh-${String(++seq).padStart(2, '0')}`,
      createdAt: ago(at),
      actor: logActor(actor, t?.id),
      // 개인정보가 삭제된 회원은 대상 식별 정보가 null (API-AUTH-013)
      target: t ? { userId: t.id, name: t.name } : { userId: null, name: null },
      type,
      content,
    }
  }
  const list: UserHistoryEntry[] = [
    entry({ days: 39 }, A, 'user-admin-e', 'USER_CREATED', contentOf.created('ADMIN', 3)),
    entry({ days: 39 }, A, 'user-admin-e', 'INVITATION_SENT', contentOf.invitation(true)),
    entry({ days: 38, hours: 1 }, A, 'user-admin-f', 'USER_CREATED', contentOf.created('GENERAL', 4)),
    ...JOINED_4.flatMap((n) => [
      entry({ days: 38, minutes: 60 - n }, A, m(n), 'USERS_BULK_REGISTERED', contentOf.bulkRegistered(4)),
      entry({ days: 38, minutes: 60 - n }, A, m(n), 'INVITATION_SENT', contentOf.invitation(true)),
    ]),
    ...JOINED_4.map((n) => entry({ days: 37, hours: 20 - n }, self, m(n), 'GOOGLE_ACCOUNT_LINKED', contentOf.linked())),
    entry({ days: 27 }, A, 'user-admin-f', 'ROLE_CHANGED', contentOf.roleChanged('GENERAL', 'ADMIN')),
    entry({ days: 25 }, self, m(3), 'GOOGLE_ACCOUNT_LINKED', contentOf.linked()),
    entry({ days: 24 }, self, m(5), 'GOOGLE_ACCOUNT_LINKED', contentOf.linked()),
    entry({ days: 20, hours: 2 }, A, 'user-admin-d', 'USER_DEACTIVATED', contentOf.deactivated()),
    // 1년 전에 비활성화된 회원의 개인정보 삭제: 목록에는 없고 이력에만 남는다 (대상 식별 정보는 지움)
    // 운영진A 가 잘못 골라 운영진으로 바꿨다가 바로 되돌림
    entry({ days: 16, hours: 3 }, A, m(13), 'ROLE_CHANGED', contentOf.roleChanged('GENERAL', 'ADMIN')),
    entry({ days: 16, hours: 2 }, A, m(13), 'ROLE_CHANGED', contentOf.roleChanged('ADMIN', 'GENERAL')),
    entry({ days: 12 }, SYSTEM_ACTOR, null, 'PERSONAL_DATA_DELETED', contentOf.purged()),
    entry({ days: 6 }, B, m(9), 'USER_CREATED', contentOf.created('GENERAL', 3)),
    entry({ days: 6 }, B, m(9), 'INVITATION_SENT', contentOf.invitation(false)),
    entry({ days: 5 }, B, m(14), 'GOOGLE_ACCOUNT_UNLINKED', contentOf.unlinked()),
    entry({ days: 5 }, B, m(14), 'INVITATION_SENT', contentOf.invitation(true)),
    entry({ days: 3 }, A, 'user-admin-c', 'USER_CREATED', contentOf.created('ADMIN', 4)),
    entry({ days: 3 }, A, 'user-admin-c', 'INVITATION_SENT', contentOf.invitation(true)),
    entry({ hours: 72 }, A, m(12), 'USER_DEACTIVATED', contentOf.deactivated()),
    entry({ hours: 68 }, A, m(12), 'USER_REACTIVATED', contentOf.reactivated()),
    entry({ days: 2 }, A, m(11), 'USER_DEACTIVATED', contentOf.deactivated()),
    entry({ hours: 26 }, B, m(99), 'USER_CREATED', contentOf.created('GENERAL', 4)),
    entry({ hours: 26 }, B, m(99), 'INVITATION_SENT', contentOf.invitation(false)),
    entry({ hours: 20 }, A, m(99), 'INVITATION_RESENT', contentOf.invitation(true)),
    entry({ hours: 20 }, A, 'user-admin-c', 'INVITATION_RESENT', contentOf.invitation(true)),
    entry({ hours: 2 }, B, m(4), 'GOOGLE_ACCOUNT_UNLINKED', contentOf.unlinked()),
    entry({ hours: 2 }, B, m(4), 'INVITATION_SENT', contentOf.invitation(true)),
  ]
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}
