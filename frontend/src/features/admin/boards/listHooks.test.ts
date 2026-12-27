import { describe, expect, it } from 'vitest'
import { pageSizeOf } from './listHooks'

describe('한 쪽에 볼 개수 (주소의 size)', () => {
  it('고를 수 있는 값만 받고, 아니면 처음 값', () => {
    expect(pageSizeOf(50, 10)).toBe(50)
    expect(pageSizeOf(100, 10)).toBe(10)
    expect(pageSizeOf(100, 20)).toBe(100)
    expect(pageSizeOf(1, 20)).toBe(20)
  })
})
