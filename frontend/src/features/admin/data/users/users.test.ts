import { beforeAll, describe, expect, it } from 'vitest'
import { SAMPLE_ACCOUNTS } from '@/features/teams/data/sampleSeed'
import { createSessionStore } from '../auth/session'
import type { AdminRepoError } from '../common/errors'
import { setMockOptions } from '../common/mockContext'
import { canChangeRole, canDeactivateUser, canReactivateUser, canResendInvitation, canUnlinkGoogle, LAST_ACTIVE_ADMIN, type PermissionActor } from '../permissions'
import { createMockAdminRepositories } from '../repositories'
import { createAdminStore, memoryStorage } from '../store'
import { contentOf, isMailFailure, LOG_TYPES } from './history'
import { everyUser, listUsers } from './linkFilter'
import { simulateInvitationMail } from './mail'
import { bulkRegisterUsers } from './registration'
import { INVITATION_HOURS, purgeAtOf, recentRange, RESEND_GAP_MS, validateUserInput } from './rules'
import { createUsersSeed } from './seed'

const NOW = Date.parse('2026-11-01T03:00:00Z')
beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))

/** 시각을 움직일 수 있는 예시 저장소 (1분 간격 제한 확인용). '나'는 운영진A */
async function signedIn(userId = 'user-admin-a') {
  const clock = { now: NOW }
  const storage = memoryStorage()
  const store = createAdminStore({ storage, now: () => clock.now })
  const repos = createMockAdminRepositories({ store, session: createSessionStore(storage), now: () => clock.now })
  await repos.auth.enter(userId)
  const user = (id: string) => store.get('users').users.find((u) => u.id === id)!
  const lastHistory = (n = 1) => store.get('users').history.slice(-n)
  return { store, repos, clock, user, lastHistory }
}
const rejects = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('실패해야 합니다')
    },
    (e: AdminRepoError) => e,
  )

const me: PermissionActor = { id: 'user-admin-a', role: 'ADMIN' }
const target = (id: string, role: 'ADMIN' | 'GENERAL', isActive = true, googleEmail: string | null = 'x@gmail.example.com') => ({ id, role, isActive, googleEmail })

describe('사용자 관리 권한 · 상태 규칙 (F-AUTH-007 · 008, F-AUTH-003)', () => {
  it('비활성화: 자기 자신 · 이미 비활성 · 마지막 활성 운영진은 막는다', () => {
    expect(canDeactivateUser(me, target('user-admin-a', 'ADMIN'), 3).reason).toBe('내 계정은 비활성화할 수 없습니다.')
    expect(canDeactivateUser(me, target('x', 'GENERAL', false), 3).reason).toBe('이미 비활성 상태입니다.')
    expect(canDeactivateUser(me, target('b', 'ADMIN'), 1).reason).toBe(LAST_ACTIVE_ADMIN)
    expect(canDeactivateUser(me, target('b', 'ADMIN'), 2).allowed).toBe(true)
    expect(canDeactivateUser(me, target('x', 'GENERAL'), 1).allowed).toBe(true)
    expect(canReactivateUser(target('x', 'GENERAL', false)).allowed).toBe(true)
    expect(canReactivateUser(target('x', 'GENERAL')).allowed).toBe(false)
  })

  it('관리 유형 변경: 마지막 활성 운영진을 일반 회원으로 바꾸지 못한다', () => {
    expect(canChangeRole(target('b', 'ADMIN'), 'GENERAL', 1).reason).toBe(LAST_ACTIVE_ADMIN)
    expect(canChangeRole(target('b', 'ADMIN'), 'GENERAL', 2).allowed).toBe(true)
    expect(canChangeRole(target('x', 'GENERAL'), 'ADMIN', 1).allowed).toBe(true)
    expect(canChangeRole(target('b', 'ADMIN'), 'ADMIN', 1).allowed).toBe(true)
  })

  it('초대 메일 재발송은 활성 · 연결 대기만, 연결 해제는 연결된 사용자만', () => {
    expect(canResendInvitation(target('x', 'GENERAL', true, null)).allowed).toBe(true)
    expect(canResendInvitation(target('x', 'GENERAL', false, null)).allowed).toBe(false)
    expect(canResendInvitation(target('x', 'GENERAL')).allowed).toBe(false)
    expect(canUnlinkGoogle(target('x', 'GENERAL')).allowed).toBe(true)
    expect(canUnlinkGoogle(target('x', 'GENERAL', true, null)).allowed).toBe(false)
  })

  it('칸 검사: 추가는 모두 필수 · 학번 10자리, 수정은 보낸 칸만', () => {
    expect(validateUserInput({}, 'create')).toEqual({
      name: '이름을 입력해 주세요.',
      studentId: '학번 숫자 10자리를 모두 입력해 주세요.',
      email: '이메일 형식을 확인해 주세요. 예: name@example.com',
      role: '유형을 선택해 주세요.',
      cohort: '기수를 선택해 주세요.',
    })
    expect(validateUserInput({ name: '예시', studentId: '2026000130', email: 'a@example.com', role: 'GENERAL', cohort: 5 }, 'create')).toEqual({})
    expect(validateUserInput({ email: 'nope' }, 'update')).toEqual({ email: '이메일 형식을 확인해 주세요. 예: name@example.com' })
    expect(validateUserInput({ cohort: 4 }, 'update')).toEqual({})
  })

  it('보조 계산: 이력 기본 30일 · 개인정보 삭제 예정 · bounce 주소 메일 실패', () => {
    expect(recentRange(NOW)).toEqual({ startDate: '2026-10-03', endDate: '2026-11-01' })
    expect(purgeAtOf('2026-01-01T00:00:00.000Z')).toBe('2027-01-01T00:00:00.000Z')
    expect(simulateInvitationMail('bounce01@example.com')).toBe(false)
    expect(simulateInvitationMail('member01@example.com')).toBe(true)
  })
})

describe('사용자 처음 데이터', () => {
  const seed = createUsersSeed({ now: NOW })
  it('21명: 운영진 6 (활성 5) + 일반 회원 15, 일반 회원은 공개 팀원 찾기 작성자와 같은 이름 · 학번', () => {
    expect(seed.users).toHaveLength(21)
    expect(seed.users.filter((u) => u.role === 'ADMIN')).toHaveLength(6)
    expect(seed.users.filter((u) => u.role === 'ADMIN' && u.isActive)).toHaveLength(5)
    for (const a of SAMPLE_ACCOUNTS) expect(seed.users.find((u) => u.studentId === a.studentId)?.name).toBe(a.name)
    expect(new Set(seed.users.map((u) => u.studentId)).size).toBe(21)
  })

  it('연결 대기 사용자만 초대 링크가 있고, 연결된 사용자는 Google 이메일이 있다', () => {
    for (const u of seed.users) expect(u.invitation === null).toBe(u.googleEmail !== null)
    const expired = seed.users.filter((u) => u.invitation && Date.parse(u.invitation.expiresAt) < NOW)
    expect(expired.map((u) => u.id)).toEqual(['user-member-09', 'user-member-14'])
    expect(seed.users.find((u) => u.id === 'user-member-09')?.invitation?.mailFailed).toBe(true)
  })

  it('이력은 API-AUTH-013 종류만 쓰고, 최근 30일 안에 20건이 넘는다. 개인정보 삭제는 대상이 비어 있다', () => {
    for (const h of seed.history) expect(LOG_TYPES).toContain(h.type)
    const { startDate } = recentRange(NOW)
    expect(seed.history.filter((h) => h.createdAt.slice(0, 10) >= startDate).length).toBeGreaterThan(20)
    expect(seed.history.find((h) => h.type === 'PERSONAL_DATA_DELETED')?.target).toEqual({ userId: null, name: null })
    // 내용에 이름 · 이메일을 넣지 않는다
    for (const h of seed.history) for (const u of seed.users) expect(h.content).not.toContain(u.name)
  })
})

describe('사용자 관리 예시 저장소 (API-AUTH-006~013)', () => {
  it('목록: 탭 인원 · 검색(이름 · 학번 · 이메일 · Google 이메일) · 학번 가림 · 20명씩', async () => {
    const { repos } = await signedIn()
    const all = await repos.users.list({})
    expect(all.total).toBe(21)
    expect(all.items).toHaveLength(20)
    expect(await repos.users.counts()).toEqual({ all: 21, ADMIN: 6, GENERAL: 15 })
    expect(await repos.users.counts('운영진')).toEqual({ all: 6, ADMIN: 6, GENERAL: 0 })
    expect(all.items[0]).toEqual({ userId: 'user-admin-a', name: '운영진A', maskedStudentId: '2026****01', email: 'admin-a@example.com', googleEmail: 'admin-a@gmail.example.com', role: 'ADMIN', cohort: 4, isActive: true, googleConnected: true })
    expect((await repos.users.list({ role: 'ADMIN' })).total).toBe(6)
    expect((await repos.users.list({ keyword: 'member03@gmail' })).items.map((r) => r.userId)).toEqual(['user-member-03'])
    expect((await repos.users.list({ keyword: '2026000001' })).items.map((r) => r.userId)).toEqual(['user-admin-a'])
    expect((await repos.users.get('user-admin-a')).studentId).toBe('2026000001')
  })

  it('연결 상태로 거르기: 서버에 조건이 없어 받아서 거르고 쪽을 다시 나눈다', async () => {
    const { repos } = await signedIn()
    const waiting = await listUsers(repos.users, 'pending', { page: 1, pageSize: 10 })
    expect(waiting.items.map((u) => u.userId)).toEqual(['user-admin-c', 'user-member-04', 'user-member-09', 'user-member-14', 'user-member-99'])
    expect(waiting).toMatchObject({ total: 5, page: 1, totalPages: 1 })
    const linked = await listUsers(repos.users, 'linked', { role: 'GENERAL', page: 9, pageSize: 10 })
    expect(linked).toMatchObject({ total: 11, page: 2, totalPages: 2 })
    expect(linked.items).toHaveLength(1)
    // 비활성이고 연결도 안 된 사람은 어느 쪽도 아니다 (초대 메일을 보낼 수 없다)
    await repos.users.setActive(['user-member-99'], false)
    expect((await everyUser(repos.users, 'pending', {})).some((u) => u.userId === 'user-member-99')).toBe(false)
    expect(await everyUser(repos.users, undefined, { keyword: '운영진' })).toHaveLength(6)
  })

  it('보내지 못한 메일 이력을 알아본다', () => {
    expect(isMailFailure({ type: 'INVITATION_SENT', content: contentOf.invitation(false) })).toBe(true)
    expect(isMailFailure({ type: 'INVITATION_RESENT', content: contentOf.invitation(true) })).toBe(false)
  })

  it('추가: 연결 대기로 들어가고 초대 메일을 보낸다. 학번 중복은 409, 메일이 실패해도 등록은 유지', async () => {
    const { repos, user, lastHistory, store } = await signedIn()
    const r = await repos.users.create({ name: '예시 멤버 30', studentId: '2026000130', email: 'm30@example.com', role: 'GENERAL', cohort: 5 })
    expect(r.invitationEmailSent).toBe(true)
    expect(user(r.userId)).toMatchObject({ role: 'GENERAL', cohort: 5, isActive: true, googleEmail: null, invitation: { mailFailed: false } })
    expect(Date.parse(user(r.userId).invitation!.expiresAt) - NOW).toBe(INVITATION_HOURS * 3_600_000)
    expect(lastHistory(2).map((h) => [h.type, h.actor.name])).toEqual([
      ['USER_CREATED', '운영진A'],
      ['INVITATION_SENT', '운영진A'],
    ])
    const dup = await rejects(repos.users.create({ name: '다른 사람', studentId: '2026000130', email: 'x@example.com', role: 'GENERAL', cohort: 5 }))
    expect([dup.code, dup.message]).toEqual(['CONFLICT', '이미 등록된 학번입니다.'])
    const sameMail = await rejects(repos.users.create({ name: '다른 사람', studentId: '2026000139', email: ' M30@example.com ', role: 'GENERAL', cohort: 5 }))
    expect(sameMail.fields).toEqual({ email: '이미 등록된 이메일입니다.' })
    const bad = await repos.users.create({ name: '예시 멤버 31', studentId: '2026000131', email: 'bounce31@example.com', role: 'ADMIN', cohort: 5 })
    expect(bad.invitationEmailSent).toBe(false)
    expect(store.get('users').users.some((u) => u.id === bad.userId)).toBe(true)
    expect((await rejects(repos.users.create({ name: '', studentId: '1', email: 'x', role: 'GENERAL', cohort: 5 }))).code).toBe('VALIDATION')
  })

  it('수정: 학번은 바뀌지 않고, 관리 유형 변경만 이력에 남는다', async () => {
    const { repos, lastHistory, store } = await signedIn()
    const before = store.get('users').history.length
    await repos.users.update('user-member-01', { name: '예시 이름', email: 'new01@example.com', cohort: 4 })
    expect((await repos.users.get('user-member-01')).email).toBe('new01@example.com')
    // 내 이메일은 그대로 다시 보내도 되고, 다른 사람의 이메일은 안 된다
    await repos.users.update('user-member-01', { email: 'new01@example.com' })
    expect((await rejects(repos.users.update('user-member-01', { email: 'admin-a@example.com' }))).fields).toEqual({ email: '이미 등록된 이메일입니다.' })
    expect(store.get('users').history.length).toBe(before)
    await repos.users.update('user-member-01', { role: 'ADMIN' })
    expect(lastHistory()[0]).toMatchObject({ type: 'ROLE_CHANGED', content: '일반 회원에서 운영진으로 변경하고 로그아웃했습니다.', target: { userId: 'user-member-01' } })
  })

  it('일괄 비활성화 · 재활성화: 하나라도 안 되면 전체를 처리하지 않는다', async () => {
    const { repos, user, lastHistory } = await signedIn()
    const self = await rejects(repos.users.setActive(['user-member-01', 'user-admin-a'], false))
    expect([self.code, self.message]).toEqual(['FORBIDDEN', '내 계정은 비활성화할 수 없습니다.'])
    expect(user('user-member-01').isActive).toBe(true)
    expect((await rejects(repos.users.setActive(['user-member-01', 'user-member-11'], false))).code).toBe('CONFLICT')
    await repos.users.setActive(['user-member-01', 'user-member-02'], false)
    expect(user('user-member-01')).toMatchObject({ isActive: false, deactivatedAt: new Date(NOW).toISOString() })
    expect(lastHistory(2).map((h) => h.type)).toEqual(['USER_DEACTIVATED', 'USER_DEACTIVATED'])
    await repos.users.setActive(['user-member-01'], true)
    expect(user('user-member-01')).toMatchObject({ isActive: true, deactivatedAt: null })
    expect((await rejects(repos.users.setActive([], true))).code).toBe('VALIDATION')
    expect((await rejects(repos.users.setActive(['nope'], true))).code).toBe('NOT_FOUND')
  })

  it('마지막 활성 운영진은 일반 회원으로 바꾸지 못한다 (409 LAST_ACTIVE_ADMIN)', async () => {
    const { repos } = await signedIn()
    await repos.users.setActive(['user-admin-b', 'user-admin-c', 'user-admin-e'], false)
    // 활성 운영진: 나(운영진A) · 운영진F
    await repos.users.update('user-admin-f', { role: 'GENERAL' })
    const last = await rejects(repos.users.update('user-admin-a', { role: 'GENERAL' }))
    expect([last.code, last.message]).toEqual(['CONFLICT', LAST_ACTIVE_ADMIN])
  })

  it('초대 메일 재발송: 1분 간격, 연결된 사용자 · 비활성은 막고, 실패하면 502', async () => {
    const { repos, clock, user, lastHistory } = await signedIn()
    await repos.users.resendInvitation('user-member-14')
    expect(lastHistory()[0].type).toBe('INVITATION_RESENT')
    expect(Date.parse(user('user-member-14').invitation!.expiresAt) - NOW).toBe(INVITATION_HOURS * 3_600_000)
    expect((await rejects(repos.users.resendInvitation('user-member-14'))).code).toBe('RATE_LIMITED')
    clock.now += RESEND_GAP_MS
    await repos.users.resendInvitation('user-member-14')
    expect((await rejects(repos.users.resendInvitation('user-member-01'))).code).toBe('CONFLICT')
    const fail = await rejects(repos.users.resendInvitation('user-member-09'))
    expect(fail.code).toBe('MAIL_FAILED')
    expect(user('user-member-09').invitation?.mailFailed).toBe(true)
    await repos.users.setActive(['user-member-99'], false)
    expect((await rejects(repos.users.resendInvitation('user-member-99'))).code).toBe('FORBIDDEN')
  })

  it('Google 연결 해제: 연결 대기로 돌리고 새 초대 메일, 이력 두 줄', async () => {
    const { repos, user, lastHistory } = await signedIn()
    expect(await repos.users.unlinkGoogle('user-member-01')).toEqual({ invitationEmailSent: true })
    expect(user('user-member-01')).toMatchObject({ googleEmail: null, invitation: { mailFailed: false } })
    expect(lastHistory(2).map((h) => h.type)).toEqual(['GOOGLE_ACCOUNT_UNLINKED', 'INVITATION_SENT'])
    expect((await rejects(repos.users.unlinkGoogle('user-member-01'))).code).toBe('CONFLICT')
  })

  it('비활성이 된 운영진은 다음 확인 때 관리자 화면에서 나간다 (로그인 해제 흉내)', async () => {
    const { repos, store } = await signedIn('user-admin-b')
    expect(await repos.auth.me()).toMatchObject({ id: 'user-admin-b' })
    store.set('users', (s) => ({ ...s, users: s.users.map((u) => (u.id === 'user-admin-b' ? { ...u, isActive: false } : u)) }))
    expect(await repos.auth.me()).toBeNull()
  })

  it('변경 이력: 기본 최근 30일 · 종류 · 검색 · 20건씩 최신순, 날짜는 둘 다 있거나 둘 다 없거나', async () => {
    const { repos } = await signedIn()
    const page1 = await repos.users.history({})
    expect(page1.pageSize).toBe(20)
    expect(page1.total).toBeGreaterThan(20)
    expect(page1.items[0].createdAt >= page1.items[1].createdAt).toBe(true)
    const unlinked = await repos.users.history({ type: 'GOOGLE_ACCOUNT_UNLINKED' })
    expect(unlinked.items.map((h) => h.target.userId)).toEqual(['user-member-04', 'user-member-14'])
    expect((await repos.users.history({ keyword: '운영진B' })).items.every((h) => h.actor.name === '운영진B' || h.target.name === '운영진B')).toBe(true)
    const old = await repos.users.history({ startDate: '2026-09-20', endDate: '2026-09-30' })
    expect(old.items.some((h) => h.type === 'USERS_BULK_REGISTERED')).toBe(true)
    expect((await rejects(repos.users.history({ startDate: '2026-10-01' }))).code).toBe('VALIDATION')
    expect((await rejects(repos.users.history({ startDate: '2026-10-05', endDate: '2026-10-01' }))).code).toBe('VALIDATION')
  })
})

describe('최종 합격자 일괄 등록 (F-RCT-010)', () => {
  it('일반 회원 · 연결 대기 · 초대 메일, 같은 학번 · 이메일은 제외, 형식 오류는 실패', async () => {
    const { store } = await signedIn()
    const actor = { kind: 'admin' as const, id: 'user-admin-a', name: '운영진A', role: 'ADMIN' as const }
    const r = bulkRegisterUsers(store, {
      people: [
        { key: 'a', name: '예시 합격자 01', studentId: '2027000101', email: 'p01@example.com', department: '컴퓨터공학과' },
        { key: 'b', name: '예시 합격자 02', studentId: '2027000102', email: 'bounce02@example.com' },
        { key: 'c', name: '중복', studentId: '2026000001', email: 'dup@example.com' },
        { key: 'd', name: '형식 오류', studentId: '12', email: 'x@example.com' },
        { key: 'e', name: '같은 이메일', studentId: '2027000105', email: 'Admin-B@example.com' },
      ],
      cohort: 5,
      actor,
      now: NOW,
    })
    expect(r.registered.map((x) => [x.key, x.mail])).toEqual([
      ['a', 'sent'],
      ['b', 'failed'],
    ])
    expect(r.skipped).toEqual([
      { key: 'c', reason: '이미 등록된 회원', userId: 'user-admin-a' },
      { key: 'e', reason: '이미 등록된 회원', userId: 'user-admin-b' },
    ])
    expect(r.failed).toEqual([{ key: 'd', reason: '학번 형식이 올바르지 않습니다.' }])
    const a = store.get('users').users.find((u) => u.studentId === '2027000101')!
    expect(a).toMatchObject({ role: 'GENERAL', cohort: 5, isActive: true, googleEmail: null, department: '컴퓨터공학과' })
    expect(store.get('users').history.slice(-4).map((h) => h.type)).toEqual(['USERS_BULK_REGISTERED', 'INVITATION_SENT', 'USERS_BULK_REGISTERED', 'INVITATION_SENT'])
  })
})
