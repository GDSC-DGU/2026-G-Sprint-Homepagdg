import { describe, expect, it } from 'vitest'
import type { ApplicationRow } from '../data/recruit/applications'
import type { RecruitRepository } from '../data/recruit/repository'
import { applicantIdFromPath, applicantPage, applicantsHref, dayKey, readList, sortParam } from './applicantList'

const read = (q: string) => {
  const p = new URLSearchParams(q)
  return readList((k) => p.get(k))
}

describe('지원자 목록 주소', () => {
  it('비우거나 잘못 적으면 처음 값', () => {
    expect(read('')).toEqual({ stage: 'DOCUMENT', result: 'all', track: '', q: '', sort: 'submittedAt' })
    expect(read('stage=interview&result=pending&track=FE&q=컴퓨터&sort=name')).toEqual({ stage: 'INTERVIEW', result: 'PENDING', track: 'FE', q: '컴퓨터', sort: 'name' })
    // 면접에는 점수순이 없다
    expect(read('stage=interview&sort=score').sort).toBe('interviewAt')
    expect(read('result=???&sort=???')).toMatchObject({ result: 'all', sort: 'submittedAt' })
    expect([sortParam('aiScore'), sortParam('submittedAt')]).toEqual(['score', null])
  })
  it('상세 주소에서 지원자 번호', () => {
    expect(applicantIdFromPath('/admin/recruit/applicants/ap-01')).toBe('ap-01')
    expect(applicantIdFromPath('/admin/recruit/applicants')).toBeNull()
    expect(applicantIdFromPath('/admin/recruit/applicants/%E0%A4%A')).toBeNull()
    expect(applicantsHref('result=pending')).toBe('/admin/recruit/applicants?result=pending')
  })
})

describe('면접 빠른순', () => {
  const row = (aid: string, interviewAt: string | null) => ({ aid, interviewAt }) as ApplicationRow
  it('일정이 없는 사람이 먼저, 그다음 이른 시각부터. 날마다 몇 명인지 다른 쪽까지 센다', async () => {
    const items = [row('c', '2027-03-15T10:00:00+09:00'), row('a', '2027-03-14T15:00:00+09:00'), row('b', '2027-03-14T14:00:00+09:00'), row('x', null)]
    const repo = { listApplications: async () => ({ items, page: 1, pageSize: 100, total: 4, totalPages: 1 }) } as unknown as RecruitRepository
    const p = await applicantPage(repo, 'r', read('stage=interview'), 1, 2)
    expect(p.items.map((r) => r.aid)).toEqual(['x', 'b'])
    expect(p.total).toBe(4)
    expect([...p.days!]).toEqual([['', 1], ['2027-03-14', 2], ['2027-03-15', 1]])
  })
  it('날짜는 한국 날짜로 묶는다', () => {
    expect(dayKey({ interviewAt: '2027-03-14T15:30:00Z' })).toBe('2027-03-15')
    expect(dayKey({ interviewAt: null })).toBe('')
  })
})
