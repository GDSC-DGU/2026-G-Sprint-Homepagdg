import { describe, expect, it } from 'vitest'
import { digitsOnly, toUserInput, validateUserForm, type UserFormValues } from './form'

const v = (over: Partial<UserFormValues> = {}): UserFormValues => ({ name: '예시 멤버 30', studentId: '2026000130', email: 'm30@example.com', role: 'GENERAL', cohort: '4', ...over })

describe('사용자 추가 · 수정 입력 확인 (P-AMB-02, F-AUTH-008)', () => {
  it('필수: 이름 · 학번 · 이메일 · 관리 유형 · 기수', () => {
    expect(validateUserForm(v(), 'add')).toEqual({})
    expect(validateUserForm(v({ name: ' ', studentId: '', email: '', cohort: '' }), 'add')).toEqual({
      name: '이름을 입력해 주세요.',
      studentId: '학번은 숫자 10자리로 입력해 주세요.',
      email: '이메일 형식을 확인해 주세요.',
      cohort: '기수를 골라 주세요.',
    })
  })

  it('학번은 숫자 10자리 (수정에서는 바꿀 수 없어 보지 않는다)', () => {
    expect(validateUserForm(v({ studentId: '202600013' }), 'add').studentId).toBe('학번은 숫자 10자리로 입력해 주세요.')
    expect(validateUserForm(v({ studentId: '' }), 'edit')).toEqual({})
    expect(digitsOnly('2026-000-130 9')).toBe('2026000130')
  })

  it('보내는 값은 앞뒤 공백을 지우고 기수는 숫자로', () => {
    expect(toUserInput(v({ name: ' 예시 ', email: ' a@example.com ', cohort: '5' }))).toEqual({ name: '예시', studentId: '2026000130', email: 'a@example.com', role: 'GENERAL', cohort: 5 })
  })
})
