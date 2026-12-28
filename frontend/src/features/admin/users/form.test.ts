import { describe, expect, it } from 'vitest'
import { bulkPlan, cohortText, statusConfirm, statusDone, unlinkConfirm } from './display'
import { digitsOnly, fromUserRow, toUserInput, userChanged, userPatch, validateUserForm, type UserFormValues } from './form'

const v = (over: Partial<UserFormValues> = {}): UserFormValues => ({ name: '예시 멤버 30', studentId: '2026000130', email: 'm30@example.com', role: 'GENERAL', cohort: '4', ...over })

describe('사용자 추가 · 수정 입력 확인 (P-AMB-02, F-AUTH-008)', () => {
  it('필수: 이름 · 학번 · 이메일 · 관리 유형 · 기수', () => {
    expect(validateUserForm(v(), 'add')).toEqual({})
    expect(validateUserForm(v({ name: ' ', studentId: '', email: '', cohort: '' }), 'add')).toEqual({
      name: '이름을 입력해 주세요.',
      studentId: '학번 숫자 10자리를 모두 입력해 주세요.',
      email: '이메일 형식을 확인해 주세요. 예: name@example.com',
      cohort: '기수를 선택해 주세요.',
    })
  })

  it('학번은 숫자 10자리 (수정에서는 바꿀 수 없어 보지 않는다)', () => {
    expect(validateUserForm(v({ studentId: '202600013' }), 'add').studentId).toBe('학번 숫자 10자리를 모두 입력해 주세요.')
    expect(validateUserForm(v({ studentId: '' }), 'edit')).toEqual({})
    expect(digitsOnly('2026-000-130 9')).toBe('2026000130')
  })

  it('보내는 값은 앞뒤 공백을 지우고 기수는 숫자로', () => {
    expect(toUserInput(v({ name: ' 예시 ', email: ' a@example.com ', cohort: '5' }))).toEqual({ name: '예시', studentId: '2026000130', email: 'a@example.com', role: 'GENERAL', cohort: 5 })
  })
  it('수정은 바꾼 칸만 보낸다. 앞뒤 공백만 다르면 바꾼 것이 아니다', () => {
    expect(userPatch(v(), v())).toBeNull()
    expect(userPatch(v({ name: ' 예시 멤버 30 ' }), v())).toBeNull()
    expect(userChanged(v({ name: '예시 멤버 30 ' }), v())).toBe(false)
    expect(userPatch(v({ email: 'new@example.com', cohort: '5' }), v())).toEqual({ email: 'new@example.com', cohort: 5 })
    expect(userChanged(v({ role: 'ADMIN' }), v())).toBe(true)
  })
})

describe('기수가 비어 있는 계정 (DB 에 직접 넣은 첫 운영진)', () => {
  const row = { userId: 'usr_1', name: '예시 운영진', maskedStudentId: '', email: '', googleEmail: null, role: 'ADMIN' as const, cohort: null, isActive: true, googleConnected: true }

  it('수정 판은 빈 칸으로 열리고, 저장하려면 기수와 이메일을 채워야 한다', () => {
    const before = fromUserRow(row)
    expect(before).toMatchObject({ email: '', cohort: '' })
    expect(validateUserForm({ ...before, name: '새 이름' }, 'edit')).toMatchObject({ email: expect.any(String), cohort: '기수를 선택해 주세요.' })
    expect(userPatch({ ...before, email: 'a@example.com', cohort: '4' }, before)).toEqual({ email: 'a@example.com', cohort: 4 })
  })

  it('목록에는 기수를 적지 않는다', () => {
    expect(cohortText(row)).toBeNull()
    expect(cohortText({ cohort: 4 })).toBe('4기')
  })
})

describe('사용자 확인 문구', () => {
  const people = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `멤버${i + 1}` }))

  it('한 사람은 이름으로, 여러 명은 수와 이름 목록으로', () => {
    expect(statusConfirm([{ name: '김민준' }], false)).toMatchObject({ title: '김민준을 비활성화할까요?', confirmLabel: '비활성화하기', tone: 'danger', items: undefined })
    expect(statusConfirm(people(7), true)).toMatchObject({ title: '7명을 다시 활성화할까요?', confirmLabel: '7명 다시 활성화하기', tone: 'default', unit: '명' })
    expect(statusDone([{ name: '이서연' }], true)).toBe('이서연을 다시 활성화했습니다.')
    expect(statusDone(people(2), false)).toBe('2명을 비활성화했습니다.')
  })

  it('연결 해제는 받는 주소를 보여 주고, 내 계정이면 내가 로그아웃된다고 말한다', () => {
    const u = { name: '김민준', email: 'member01@example.com', googleEmail: 'member01@gmail.example.com' }
    expect(unlinkConfirm(u, false)).toMatchObject({ title: '김민준의 Google 연결을 해제할까요?', facts: [['연결된 계정', u.googleEmail], ['받는 주소', u.email]] })
    expect(unlinkConfirm(u, true).body).toContain('지금 사용 중인 내 계정이 바로 로그아웃되고')
  })

  it('한꺼번에: 섞어 골랐거나 내 계정이 있으면 이유를 말한다', () => {
    const on = { userId: 'a', isActive: true }
    const off = { userId: 'b', isActive: false }
    expect(bulkPlan([on], 'me')).toEqual({ isActive: false })
    expect(bulkPlan([off], 'me')).toEqual({ isActive: true })
    expect(bulkPlan([on, off], 'me').blocked).toContain('한쪽만 선택해 주세요')
    expect(bulkPlan([on], 'a').blocked).toBe('내 계정은 비활성화할 수 없습니다.')
  })
})
