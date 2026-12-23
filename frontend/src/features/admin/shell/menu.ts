import { canAccessArea, type AdminArea } from '../data/permissions'
import type { AdminRole } from '../data/common/types'
import { adminPath } from '../screens'

/**
 * 왼쪽 메뉴 (F-ACM-003 3, 2026-12-23 새 디자인). 하는 일로 묶는다: 게시판 · 홈페이지 · 모집 · 계정. 메뉴 이름이 그 화면의 제목이다.
 * 권한에 맞는 메뉴만 보인다: data/permissions.ts 의 AREA_ACCESS (지금은 모든 구역이 운영진).
 * 하위 주소(글쓰기 · 상세)에 있어도 그 메뉴가 '지금 메뉴'로 강조된다 (NavLink 가 주소 앞부분으로 맞춤).
 */
export interface MenuLink {
  label: string
  to: string
  area: AdminArea
  /** 이 주소에서만 강조 (다른 메뉴 주소의 앞부분인 것: 대시보드 · 사진과 포스터 · 지원서 질문 · 사용자) */
  end?: boolean
}

export interface MenuGroup {
  label: string
  children: readonly MenuLink[]
}

export type MenuItem = MenuLink | MenuGroup

export const isGroup = (m: MenuItem): m is MenuGroup => 'children' in m

export const ADMIN_MENU: readonly MenuItem[] = [
  { label: '대시보드', to: adminPath.dashboard, area: 'dashboard', end: true },
  {
    label: '게시판',
    children: [
      { label: '팀원 찾기', to: adminPath.teams, area: 'boards' },
      { label: '소식', to: adminPath.community, area: 'boards' },
    ],
  },
  {
    label: '홈페이지',
    children: [
      { label: '프로젝트', to: adminPath.projects, area: 'projects' },
      { label: '사진과 포스터', to: adminPath.photos, area: 'contents', end: true },
      { label: '활동 후기', to: adminPath.reviews, area: 'contents' },
    ],
  },
  {
    label: '모집',
    children: [
      { label: '모집 회차', to: adminPath.recruitRounds, area: 'recruit' },
      { label: '지원서 질문', to: adminPath.recruitForm, area: 'recruit', end: true },
      { label: '평가 기준', to: adminPath.recruitCriteria, area: 'recruit' },
      { label: '지원자', to: adminPath.applicants, area: 'recruit' },
      { label: '메일 문구', to: adminPath.templates, area: 'recruit' },
    ],
  },
  {
    label: '계정',
    children: [
      { label: '사용자', to: adminPath.users, area: 'users', end: true },
      { label: '변경 이력', to: adminPath.userHistory, area: 'users' },
    ],
  },
]

/** 이 관리 유형이 볼 수 있는 메뉴만 (묶음 안이 다 빠지면 묶음도 뺀다) */
export function visibleMenu(role: AdminRole, menu: readonly MenuItem[] = ADMIN_MENU): MenuItem[] {
  return menu.flatMap((m): MenuItem[] => {
    if (!isGroup(m)) return canAccessArea(role, m.area) ? [m] : []
    const children = m.children.filter((c) => canAccessArea(role, c.area))
    return children.length ? [{ ...m, children }] : []
  })
}
