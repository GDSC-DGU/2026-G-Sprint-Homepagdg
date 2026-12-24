import { describe, expect, it } from 'vitest'
import { deleteConfirm, directionParticle, doneMessage, objectParticle } from './confirmText'
import { formatDate, formatDateTime, formatDateTimeLong, formatDay, formatDaySpan, formatPeriod, formatWhen, relativeTime } from './format'
import { pageList } from './pagination'

describe('날짜 · 시각 표기 (한국 시간)', () => {
  it('UTC 시각도 한국 날짜 · 시각으로', () => {
    // 2026-10-23 05:00 UTC = 14:00 KST (금)
    expect(formatDateTimeLong('2026-10-23T05:00:00Z')).toBe('2026.10.23(금) 14:00')
    expect(formatDateTime('2026-10-31T15:30:00Z')).toBe('2026.11.1 00:30')
    expect(formatDate('2026-11-01')).toBe('2026.11.1')
    expect(formatDay('2026-10-14')).toBe('2026.10.14(수)')
  })
  it('기간', () => {
    expect(formatPeriod('2026-10-23', '2026-10-25')).toBe('2026.10.23~10.25')
    expect(formatPeriod('2026-12-31', '2027-01-01')).toBe('2026.12.31~2027.1.1')
    expect(formatPeriod('2026-10-23', null)).toBe('2026.10.23')
    expect(formatDaySpan('2027-01-30', '2027-01-31')).toBe('2027.1.30(토)~1.31(일)')
    expect(formatDaySpan('2026-12-31', '2027-01-01')).toBe('2026.12.31(목)~2027.1.1(금)')
    expect(formatDaySpan('2027-01-22', '2027-01-22')).toBe('2027.1.22(금)')
  })
  it('표 안의 올린 때: 오늘 · 올해 · 지난 해', () => {
    const now = Date.parse('2026-12-23T03:00:00Z')
    expect(formatWhen('2026-12-22T23:20:00Z', now)).toBe('오늘 08:20')
    expect(formatWhen('2026-12-22T06:20:00Z', now)).toBe('12.22 15:20')
    expect(formatWhen('2025-12-23T03:00:00Z', now)).toBe('2025.12.23')
  })
  it('경과 시간 (대시보드)', () => {
    const now = Date.parse('2026-11-01T03:00:00Z')
    expect(relativeTime('2026-11-01T02:59:40Z', now)).toBe('방금 전')
    expect(relativeTime('2026-11-01T02:48:00Z', now)).toBe('12분 전')
    expect(relativeTime('2026-11-01T00:00:00Z', now)).toBe('3시간 전')
    expect(relativeTime('2026-10-30T03:00:00Z', now)).toBe('2일 전')
    expect(relativeTime('2026-10-01T03:00:00Z', now)).toBe('2026.10.1')
  })
})

describe('확인 문구 규칙', () => {
  it('무엇을 몇 개 지우는지 적는다', () => {
    expect(deleteConfirm('글', 3, undefined, ['가'])).toEqual({ title: '글 3개를 삭제할까요?', body: undefined, items: ['가'], confirmLabel: '글 3개 삭제하기', tone: 'danger' })
    expect(deleteConfirm('댓글', 1).title).toBe('댓글 1개를 삭제할까요?')
    expect(deleteConfirm('사용자', 2).title).toBe('사용자 2명을 삭제할까요?')
  })
  it('결과 토스트: 단위 + 을/를', () => {
    expect(doneMessage('글', 3, '삭제')).toBe('글 3개를 삭제했습니다.')
    expect(doneMessage('사용자', 2, '비활성화')).toBe('사용자 2명을 비활성화했습니다.')
  })
  it('을/를 고르기', () => {
    expect(objectParticle('게시글')).toBe('을')
    expect(objectParticle('프로젝트')).toBe('를')
    expect(objectParticle('Teams')).toBe('를')
    expect(objectParticle('PIN')).toBe('을')
  })
  it('으로/로 고르기: 받침이 없거나 ㄹ이면 로', () => {
    expect(['합격', '미정', '서류', '서울'].map(directionParticle)).toEqual(['으로', '으로', '로', '로'])
  })
})

describe('페이지 번호', () => {
  it('7쪽 이하는 모두, 넘으면 처음 · 끝 · 지금 앞뒤', () => {
    expect(pageList(2, 5)).toEqual([1, 2, 3, 4, 5])
    expect(pageList(1, 12)).toEqual([1, 2, 3, 4, null, 12])
    expect(pageList(6, 12)).toEqual([1, null, 5, 6, 7, null, 12])
    expect(pageList(12, 12)).toEqual([1, null, 9, 10, 11, 12])
  })
})
