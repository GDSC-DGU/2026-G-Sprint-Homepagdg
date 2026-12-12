import type { Role } from '../data/common/types'
import { validateUserInput, type UserFormErrors } from '../data/users/rules'
import type { UserCreateInput } from '../data/users/types'

/**
 * 사용자 추가 · 수정 팝업(P-AMB-02)의 입력값. 서버(예시 저장소)와 같은 규칙(data/users/rules.ts validateUserInput)으로 미리 본다.
 * 칸 이름은 저장소 오류의 fields 와 같다 (name · studentId · email · role · cohort).
 */
export interface UserFormValues {
  name: string
  studentId: string
  email: string
  role: Role
  /** 고르기 칸 값 ('4') */
  cohort: string
}

export type { UserFormErrors }

export const toUserInput = (v: UserFormValues): UserCreateInput => ({ name: v.name.trim(), studentId: v.studentId, email: v.email.trim(), role: v.role, cohort: Number(v.cohort) })

/** mode: add = 학번도 확인, edit = 학번은 바꿀 수 없어 보지 않는다 */
export function validateUserForm(v: UserFormValues, mode: 'add' | 'edit'): UserFormErrors {
  const input = toUserInput(v)
  if (mode === 'add') return validateUserInput(input, 'create')
  const { studentId: _ignored, ...rest } = input
  return validateUserInput(rest, 'update')
}

/** 학번 입력: 숫자만 남기고 10자리까지 */
export const digitsOnly = (s: string) => s.replace(/\D/g, '').slice(0, 10)
