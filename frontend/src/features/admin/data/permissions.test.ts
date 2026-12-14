import { describe, expect, it } from 'vitest'
import { ADMIN_MENU, isGroup, visibleMenu } from '../shell/menu'
import { AREA_ACCESS, areaOfPath, canAccessPath, canUnlockApplicantResult, canUseAdmin, PERMISSION_TABLE, type PermissionActor } from './permissions'

const me: PermissionActor = { id: 'user-admin-a', role: 'ADMIN' }

describe('관리자 화면에 들어올 수 있는 계정 (F-AUTH-007 2 · 3)', () => {
  it('운영진(ADMIN)이고 활성인 계정만', () => {
    expect(canUseAdmin({ role: 'ADMIN', isActive: true }).allowed).toBe(true)
    expect(canUseAdmin({ role: 'GENERAL', isActive: true })).toEqual({ allowed: false, reason: '운영진만 쓸 수 있는 페이지입니다.' })
    expect(canUseAdmin({ role: 'ADMIN', isActive: false }).allowed).toBe(false)
  })
})

describe('메뉴 · 주소 권한 (F-ACM-003)', () => {
  it('주소에서 구역을 읽는다', () => {
    expect(areaOfPath('/admin')).toBe('dashboard')
    expect(areaOfPath('/admin/')).toBe('dashboard')
    expect(areaOfPath('/admin/users/history')).toBe('users')
    expect(areaOfPath('/admin/recruit/applicants/abc')).toBe('recruit')
    expect(areaOfPath('/admin/nope')).toBeNull()
    expect(areaOfPath('/projects')).toBeNull()
  })

  it('지금은 모든 구역이 운영진: 모든 메뉴가 보이고 모든 주소에 들어간다', () => {
    for (const roles of Object.values(AREA_ACCESS)) expect(roles).toEqual(['ADMIN'])
    expect(visibleMenu('ADMIN')).toEqual(ADMIN_MENU)
    expect(canAccessPath('ADMIN', '/admin/users/history')).toBe(true)
  })

  it('어떤 구역을 닫으면 메뉴에서 빠지고, 주소로 들어오면 막힌다 (모르는 주소는 404 로)', () => {
    const original = AREA_ACCESS.users
    try {
      ;(AREA_ACCESS as Record<string, readonly string[]>).users = []
      expect(visibleMenu('ADMIN').some((m) => !isGroup(m) && m.area === 'users')).toBe(false)
      expect(canAccessPath('ADMIN', '/admin/users/history')).toBe(false)
      expect(canAccessPath('ADMIN', '/admin/nope')).toBe(true)
    } finally {
      ;(AREA_ACCESS as Record<string, readonly string[]>).users = original
    }
  })

  it('사이드바 메뉴 순서 = 명세 (대시보드, 게시판, 프로젝트, 콘텐츠, 사용자, 모집)', () => {
    expect(ADMIN_MENU.map((m) => m.label)).toEqual(['대시보드', '게시판 관리', '프로젝트 관리', '홈페이지 콘텐츠', '사용자 관리', '모집 관리'])
    const groups = ADMIN_MENU.filter(isGroup)
    expect(groups.map((g) => g.children.map((c) => c.label))).toEqual([
      ['Teams', 'Community'],
      ['모집 회차', '지원폼 작성', '지원자 관리', '이메일 템플릿'],
    ])
  })
})

describe('모집 관리 권한', () => {
  it('결과 잠금 해제는 운영진 모두 (예전 명세의 Lead 만은 없어짐)', () => {
    expect(canUnlockApplicantResult(me).allowed).toBe(true)
  })
})

describe('권한 표 (docs/ADMIN.md)', () => {
  it('일반 회원은 관리 행동을 하나도 못 하고, 운영진의 제한은 표에 적혀 있다', () => {
    expect(PERMISSION_TABLE.every((r) => r.general.startsWith('불가'))).toBe(true)
    expect(PERMISSION_TABLE.map((r) => r.spec)).toEqual(expect.arrayContaining(['F-AUTH-003', 'F-AUTH-007', 'F-AUTH-008', 'F-ARC-017']))
    expect(PERMISSION_TABLE.find((r) => r.action === '사용자 비활성화')?.admin).toContain('자기 자신')
  })
})
