import { AdminRepoError } from '../common/errors'
import { createAdminCall, seg, serverCodeOf, type AdminHttpOptions } from '../common/http'
import type { Page } from '../common/types'
import { ALREADY_LINKED, INACTIVE_NO_MAIL, LAST_ACTIVE_ADMIN } from '../permissions'
import { ADMIN_ONLY, CHECK_INPUT, DUPLICATE_EMAIL, DUPLICATE_STUDENT_ID, MAIL_NOT_SENT, RESEND_TOO_SOON, SELF_DEACTIVATION, USER_NOT_FOUND, USERS_PAGE_SIZE } from './rules'
import type { UsersRepository } from './repository'
import type { InvitationResult, UserDetail, UserHistoryEntry, UserRow } from './types'

/**
 * 사용자 관리 저장소의 실제 서버 구현 (VITE_ADMIN_USERS=live). 명세: docs/api/openapi.yaml AUTH-006~013.
 * 부르는 방법(주소 · 로그인 · 실패 알리기)은 common/http.ts.
 * - 서버의 실패 문장은 '이미 등록된 학번'처럼 짧은 말이라, 아는 오류 코드는 화면 문장으로 바꾼다 (KNOWN)
 * - 유형 탭의 인원 수를 주는 API 가 없어 목록(008)을 1명씩만 받아 전체 개수를 읽는다
 */
export interface HttpUsersOptions extends AdminHttpOptions {
  /** 저장 · 변경이 성공한 뒤 (화면이 목록을 다시 받게) */
  onChange?: () => void
}

interface PaginationDto {
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
}

/** 서버 오류 코드 → 화면 문장. fields 가 있으면 그 칸 아래에 보인다 */
const KNOWN: Record<string, { message: string; field?: 'studentId' | 'email' }> = {
  AUTH_REQUIRED: { message: '로그인이 끝났습니다. 다시 로그인해 주세요.' },
  FORBIDDEN: { message: ADMIN_ONLY },
  VALIDATION_FAILED: { message: CHECK_INPUT },
  USER_NOT_FOUND: { message: USER_NOT_FOUND },
  STUDENT_ID_ALREADY_EXISTS: { message: DUPLICATE_STUDENT_ID, field: 'studentId' },
  EMAIL_ALREADY_EXISTS: { message: DUPLICATE_EMAIL, field: 'email' },
  LAST_ACTIVE_ADMIN: { message: LAST_ACTIVE_ADMIN },
  SELF_DEACTIVATION_NOT_ALLOWED: { message: SELF_DEACTIVATION },
  USER_INACTIVE: { message: INACTIVE_NO_MAIL },
  USER_ALREADY_LINKED: { message: ALREADY_LINKED },
  INVITATION_RESEND_TOO_SOON: { message: `${RESEND_TOO_SOON} 잠시 뒤 다시 보내 주세요.` },
  MAIL_SEND_FAILED: { message: MAIL_NOT_SENT },
}

function inOurWords(e: unknown): unknown {
  if (!(e instanceof AdminRepoError)) return e
  const known = KNOWN[serverCodeOf(e) ?? '']
  return known ? new AdminRepoError(e.code, known.message, { detail: e.detail, ...(known.field && { fields: { [known.field]: known.message } }) }) : e
}

/** 이력 내용 속 관리 유형 코드를 화면 말로 ('GENERAL에서 ADMIN으로 변경' → '일반 회원에서 운영진으로 변경') */
export const readableContent = (content: string) =>
  content
    .replace(/GENERAL(으로|로)/g, '일반 회원으로')
    .replace(/ADMIN(으로|로)/g, '운영진으로')
    .replaceAll('GENERAL', '일반 회원')
    .replaceAll('ADMIN', '운영진')

export function createHttpUsersRepository({ onChange, ...options }: HttpUsersOptions): UsersRepository {
  const raw = createAdminCall(options)
  const call: typeof raw = async (method, path, body) => {
    try {
      return await raw(method, path, body)
    } catch (e) {
      throw inOurWords(e)
    }
  }
  const change = async <T>(run: Promise<T>): Promise<T> => {
    const v = await run
    onChange?.()
    return v
  }

  /** 쪽으로 나뉜 목록. 줄어든 목록의 뒤쪽을 열면(빈 쪽) 마지막 쪽을 다시 받는다 */
  const paged = async <D extends { pagination: PaginationDto }, T>(path: string, page: number, params: Record<string, string | undefined>, items: (d: D) => T[]): Promise<Page<T>> => {
    const at = async (n: number) => {
      const q = new URLSearchParams()
      for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
      q.set('page', String(n))
      return call<D>('GET', `${path}?${q}`)
    }
    let d = await at(page)
    if (page > 1 && page > d.pagination.totalPages && d.pagination.totalCount > 0) d = await at(d.pagination.totalPages)
    const { totalCount, totalPages, pageSize } = d.pagination
    return { items: items(d), total: totalCount, page: totalCount > 0 ? d.pagination.page : 1, pageSize, totalPages: Math.max(1, totalPages) }
  }
  const list: UsersRepository['list'] = ({ role, keyword, page = 1, pageSize = USERS_PAGE_SIZE }) =>
    paged<{ users: UserRow[]; pagination: PaginationDto }, UserRow>('/users', page, { role, keyword: keyword?.trim(), pageSize: String(pageSize) }, (d) => d.users)

  return {
    list,
    counts: async (keyword) => {
      const [all, admins] = await Promise.all([list({ keyword, pageSize: 1 }), list({ role: 'ADMIN', keyword, pageSize: 1 })])
      return { all: all.total, ADMIN: admins.total, GENERAL: Math.max(0, all.total - admins.total) }
    },
    get: async (userId) => (await call<{ user: UserDetail }>('GET', `/users/${seg(userId)}`)).user,
    create: (input) => change(call<{ userId: string } & InvitationResult>('POST', '/users', { ...input, name: input.name.trim(), email: input.email.trim() })),
    update: async (userId, input) => {
      await change(call<null>('PATCH', `/users/${seg(userId)}`, input))
    },
    setActive: async (userIds, isActive) => {
      await change(call<null>('PATCH', '/users/status', { userIds, isActive }))
    },
    resendInvitation: async (userId) => {
      await change(call<null>('POST', `/users/${seg(userId)}/invitations`))
    },
    unlinkGoogle: (userId) => change(call<InvitationResult>('DELETE', `/users/${seg(userId)}/google-account`)),
    history: ({ type, startDate, endDate, keyword, page = 1 }) =>
      paged<{ logs: UserHistoryEntry[]; pagination: PaginationDto }, UserHistoryEntry>('/user-change-logs', page, { type, startDate, endDate, keyword: keyword?.trim() }, (d) => d.logs.map((h) => ({ ...h, content: readableContent(h.content) }))),
  }
}
