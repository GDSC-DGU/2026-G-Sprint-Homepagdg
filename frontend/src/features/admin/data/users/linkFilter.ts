import type { Page } from '../common/types'
import type { UsersRepository } from './repository'
import { USERS_PAGE_MAX, USERS_PAGE_SIZE } from './rules'
import type { UserListQuery, UserRow } from './types'

/** Google 연결 상태로 거르기: linked 연결한 사람 · pending 아직 연결하지 않은 활성 사용자 */
export type LinkFilter = 'linked' | 'pending'

export const matchesLink = (u: Pick<UserRow, 'googleConnected' | 'isActive'>, link: LinkFilter) => (link === 'linked' ? u.googleConnected : u.isActive && !u.googleConnected)

type Source = Pick<UsersRepository, 'list'>

/** 조건에 맞는 전부 (쪽마다 100명씩 이어 받는다) */
async function listAll(users: Source, query: UserListQuery): Promise<Page<UserRow>> {
  const first = await users.list({ ...query, page: 1, pageSize: USERS_PAGE_MAX })
  const items = [...first.items]
  for (let page = 2; page <= first.totalPages; page++) items.push(...(await users.list({ ...query, page, pageSize: USERS_PAGE_MAX })).items)
  return { ...first, items }
}

/**
 * 사용자 목록 + 연결 상태로 거르기. API-AUTH-008 에는 연결 상태 조건이 없어, 이 조건을 고르면 나머지 조건에 맞는 사람을
 * 모두 받아 화면에서 거른다 (챕터 인원이 백 명 안팎이라 한두 번이면 끝난다). 서버에 조건이 생기면 쿼리로 넘기고 이 함수를 지운다.
 */
export async function listUsers(users: Source, link: LinkFilter | undefined, { page = 1, pageSize = USERS_PAGE_SIZE, ...rest }: UserListQuery): Promise<Page<UserRow>> {
  if (!link) return users.list({ ...rest, page, pageSize })
  const all = await listAll(users, rest)
  const rows = all.items.filter((u) => matchesLink(u, link))
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
  const at = Math.min(Math.max(1, page), totalPages)
  return { ...all, items: rows.slice((at - 1) * pageSize, at * pageSize), total: rows.length, page: at, pageSize, totalPages }
}

/** 조건에 맞는 사용자 전부 ('N명 모두 선택') */
export async function everyUser(users: Source, link: LinkFilter | undefined, query: UserListQuery): Promise<UserRow[]> {
  const { items } = await listAll(users, query)
  return link ? items.filter((u) => matchesLink(u, link)) : items
}
