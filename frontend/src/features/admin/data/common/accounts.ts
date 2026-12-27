import type { ActorRef, AdminRole, Role } from './types'

/**
 * 사용자 · 운영진 계정의 '뼈대' 필드. 인증(auth) · 권한(permissions) · 대시보드가 이 필드만 읽는다.
 * 사용자 관리 구역(data/users/types.ts 의 AdminUser)은 이것을 늘려 쓴다. 이 필드의 이름 · 뜻은 바꾸지 않는다.
 * 이름은 API 명세(API-AUTH-008 · 009)의 필드와 같다: role · cohort · isActive · googleEmail.
 */
export interface UserCore {
  id: string
  /** 예시 이름: '운영진A' · '예시 멤버 01' (지어낸 사람이 실제 사람처럼 보이지 않게) */
  name: string
  /** 숫자 10자리. 화면에는 maskStudentId 로 가려 보인다 */
  studentId: string
  /** 초대 메일 · 연락용 주소. 예시 주소는 @example.com */
  email: string
  role: Role
  /** 기수 */
  cohort: number
  /** 비활성이면 로그인할 수 없다 (F-AUTH-008 4) */
  isActive: boolean
  /** 연결된 Google 계정 이메일. 연결 대기면 null (googleConnected = googleEmail !== null) */
  googleEmail: string | null
}

/** 로그인한 운영진 (관리자 화면의 '나') */
export interface AdminMe {
  id: string
  name: string
  role: AdminRole
}

export const actorOf = (u: Pick<UserCore, 'id' | 'name' | 'role'>): ActorRef => ({ kind: 'admin', id: u.id, name: u.name, role: u.role })

export const SYSTEM_ACTOR: ActorRef = { kind: 'system', name: '시스템' }

/** '운영진A' · '시스템' · '본인' (처리자 표시. 운영진끼리 권한 차이가 없어 관리 유형은 붙이지 않는다) */
export function actorLabel(a: ActorRef | null | undefined): string {
  if (!a) return '-'
  return a.name
}

/**
 * 예시 데이터에서 '나'로 쓰는 운영진 (운영진A). 공개 로그인의 [예시 운영진으로 로그인]과 같은 사람이다.
 * 실제 Google 로그인으로 들어온 운영진도 관리자 데이터가 예시인 동안에는 이 계정으로 들어간다 (auth/AdminAuthProvider.tsx).
 */
export const EXAMPLE_ADMIN_ID = 'user-admin-a'

/**
 * 공통 seed: 예시 운영진 4명. 사용자 관리 구역 seed(data/users/seed.ts)가 이 목록을 그대로 앞에 넣는다.
 * 지우지 마세요 (관리자 화면의 '나' · 다른 구역 seed 의 처리자가 이 계정을 쓴다).
 * 운영진C 는 Google 연결 대기(초대 메일만 받음), 운영진D 는 비활성.
 */
export const ADMIN_ACCOUNT_SEED: readonly UserCore[] = [
  { id: 'user-admin-a', name: '운영진A', studentId: '2026000001', email: 'admin-a@example.com', role: 'ADMIN', cohort: 4, isActive: true, googleEmail: 'admin-a@gmail.example.com' },
  { id: 'user-admin-b', name: '운영진B', studentId: '2026000002', email: 'admin-b@example.com', role: 'ADMIN', cohort: 4, isActive: true, googleEmail: 'admin-b@gmail.example.com' },
  { id: 'user-admin-c', name: '운영진C', studentId: '2026000003', email: 'admin-c@example.com', role: 'ADMIN', cohort: 4, isActive: true, googleEmail: null },
  { id: 'user-admin-d', name: '운영진D', studentId: '2025000004', email: 'admin-d@example.com', role: 'ADMIN', cohort: 3, isActive: false, googleEmail: 'admin-d@gmail.example.com' },
]
