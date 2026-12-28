import type { Role } from '../data/common/types'
import { CURRENT_COHORT, validateUserInput, type UserFormErrors } from '../data/users/rules'
import type { UserCreateInput, UserRow, UserUpdateInput } from '../data/users/types'

/**
 * 사용자 추가 · 수정 판(P-AMB-02)의 입력값. 서버(예시 저장소)와 같은 규칙(data/users/rules.ts validateUserInput)으로 미리 본다.
 * 칸 이름은 저장소 오류의 fields 와 같다 (name · studentId · email · role · cohort).
 */
export interface UserFormValues {
  name: string
  studentId: string
  email: string
  role: Role
  /** 고른 칩 값 ('4') */
  cohort: string
}

export type { UserFormErrors }

export const toUserInput = (v: UserFormValues): UserCreateInput => ({ name: v.name.trim(), studentId: v.studentId, email: v.email.trim(), role: v.role, cohort: Number(v.cohort) })

export const emptyUserForm = (): UserFormValues => ({ name: '', studentId: '', email: '', role: 'GENERAL', cohort: String(CURRENT_COHORT) })

/** 학번은 바꿀 수 없어 비워 둔다 (목록에는 가린 학번만 있다) */
export const fromUserRow = (u: UserRow): UserFormValues => ({ name: u.name, studentId: '', email: u.email, role: u.role, cohort: u.cohort === null ? '' : String(u.cohort) })

export const userChanged = (v: UserFormValues, initial: UserFormValues) => (Object.keys(initial) as (keyof UserFormValues)[]).some((k) => v[k].trim() !== initial[k].trim())

/** 바꾼 칸만 (API-AUTH-011). 바뀐 것이 없으면 null */
export function userPatch(v: UserFormValues, initial: UserFormValues): UserUpdateInput | null {
  const next = toUserInput(v)
  const before = toUserInput(initial)
  const patch: UserUpdateInput = {
    ...(next.name !== before.name && { name: next.name }),
    ...(next.email !== before.email && { email: next.email }),
    ...(next.role !== before.role && { role: next.role }),
    ...(next.cohort !== before.cohort && { cohort: next.cohort }),
  }
  return Object.keys(patch).length ? patch : null
}

/** mode: add = 학번도 확인, edit = 학번은 바꿀 수 없어 보지 않는다 */
export function validateUserForm(v: UserFormValues, mode: 'add' | 'edit'): UserFormErrors {
  const input = toUserInput(v)
  if (mode === 'add') return validateUserInput(input, 'create')
  const { studentId: _ignored, ...rest } = input
  return validateUserInput(rest, 'update')
}

/** 학번 입력: 숫자만 남기고 10자리까지 */
export const digitsOnly = (s: string) => s.replace(/\D/g, '').slice(0, 10)
