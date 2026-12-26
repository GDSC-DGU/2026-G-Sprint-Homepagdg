import { describe, expect, it } from 'vitest'
import { authModeFrom, openPartsFrom } from './openParts'

describe('운영 배포에서 열 화면', () => {
  it('개발 화면 · dev · PR 미리보기에서는 예시여도 모두 보인다', () => {
    expect(openPartsFrom({})).toEqual({ login: true, teams: true })
    expect(openPartsFrom({ VITE_DEPLOY: '', VITE_AUTH: 'example' })).toEqual({ login: true, teams: true })
  })

  it('운영에서는 예시 로그인과 예시 글을 숨기고, 실제 서버를 켠 것만 연다', () => {
    const prod = { VITE_DEPLOY: 'production' }
    expect(openPartsFrom(prod)).toEqual({ login: false, teams: false })
    expect(openPartsFrom({ ...prod, VITE_AUTH: 'example' })).toEqual({ login: false, teams: false })
    expect(openPartsFrom({ ...prod, VITE_AUTH: 'google' })).toEqual({ login: true, teams: false })
    expect(openPartsFrom({ ...prod, VITE_AUTH: 'google', VITE_TEAMS: 'live' })).toEqual({ login: true, teams: true })
  })
})

describe('로그인 방식', () => {
  it('VITE_AUTH 가 먼저, 비어 있으면 VITE_DATA_SOURCE 를 따른다', () => {
    expect(authModeFrom({ VITE_AUTH: 'google', VITE_DATA_SOURCE: 'mock' })).toBe('google')
    expect(authModeFrom({ VITE_AUTH: 'example', VITE_DATA_SOURCE: 'http' })).toBe('example')
    expect(authModeFrom({ VITE_DATA_SOURCE: 'http' })).toBe('google')
    expect(authModeFrom({ VITE_AUTH: '', VITE_DATA_SOURCE: 'mock' })).toBe('example')
    expect(authModeFrom({})).toBe('example')
  })
})
