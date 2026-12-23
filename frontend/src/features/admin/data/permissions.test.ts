import { describe, expect, it } from 'vitest'
import { ADMIN_MENU, isGroup, visibleMenu } from '../shell/menu'
import { AREA_ACCESS, areaOfPath, canAccessPath, canUseAdmin, PERMISSION_TABLE } from './permissions'

describe('관리자 화면에 들어올 수 있는 계정 (F-AUTH-007 2 · 3)', () => {
  it('운영진(ADMIN)이고 활성인 계정만', () => {
    expect(canUseAdmin({ role: 'ADMIN', isActive: true }).allowed).toBe(true)
    expect(canUseAdmin({ role: 'GENERAL', isActive: true })).toEqual({ allowed: false, reason: '운영진만 사용할 수 있는 화면입니다.' })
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
      expect(visibleMenu('ADMIN').some((m) => (isGroup(m) ? m.label === '계정' : m.area === 'users'))).toBe(false)
      expect(canAccessPath('ADMIN', '/admin/users/history')).toBe(false)
      expect(canAccessPath('ADMIN', '/admin/nope')).toBe(true)
    } finally {
      ;(AREA_ACCESS as Record<string, readonly string[]>).users = original
    }
  })

  it('메뉴 묶음과 순서 (2026-12-23 새 디자인)', () => {
    expect(ADMIN_MENU.map((m) => m.label)).toEqual(['대시보드', '게시판', '홈페이지', '모집', '계정'])
    expect(ADMIN_MENU.filter(isGroup).map((g) => g.children.map((c) => c.label))).toEqual([
      ['팀원 찾기', '소식'],
      ['프로젝트', '사진과 포스터', '활동 후기'],
      ['모집 회차', '지원서 질문', '평가 기준', '지원자', '메일 문구'],
      ['사용자', '변경 이력'],
    ])
  })
})

describe('권한 표 (docs/ADMIN.md)', () => {
  it('일반 회원은 관리 행동을 하나도 못 하고, 운영진의 제한은 표에 적혀 있다', () => {
    expect(PERMISSION_TABLE.every((r) => r.general.startsWith('불가'))).toBe(true)
    expect(PERMISSION_TABLE.map((r) => r.spec)).toEqual(expect.arrayContaining(['F-AUTH-003', 'F-AUTH-007', 'F-AUTH-008', 'API-RCT-020']))
    expect(PERMISSION_TABLE.find((r) => r.action === '사용자 비활성화')?.admin).toContain('자기 자신')
  })
})
