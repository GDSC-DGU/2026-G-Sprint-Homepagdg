import { describe, expect, it } from 'vitest'
import { photoCaption } from './photos'

describe('사진 위에 적는 말', () => {
  it('기수 · 행사 이름 · 날짜. 회차는 뺀다', () => {
    expect(photoCaption({ event: '1기 웰컴 세션', date: '2023-09-15', generation: 1 })).toBe('1기 웰컴 세션, 2023.9.15')
    expect(photoCaption({ event: '5차 캠핑 세미나', date: '2023-12-01', generation: 1 })).toBe('1기 캠핑 세미나, 2023.12.1')
    expect(photoCaption({ event: '2학기 종강총회', date: '2023-12-22', generation: 1 })).toBe('1기 종강총회, 2023.12.22')
  })
  it('기수를 모르면 행사 이름부터', () => {
    expect(photoCaption({ event: '동홍동락', date: '2026-12-22' })).toBe('동홍동락, 2026.12.22')
  })
})
