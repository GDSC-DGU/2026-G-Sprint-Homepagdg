import { describe, expect, it } from 'vitest'
import recruitingJson from './recruiting.json'
import {
  APPLY_PATH,
  applyTarget,
  lastWindowOf,
  recruitStatus,
  recruitingProblems,
  serverRecruitStatus,
  type RecruitingCurrent,
  type RecruitingSource,
  type ServerRecruitment,
} from './recruitingStatus'

const CHANNEL = 'https://www.instagram.com/gdg.donggukuniv/'
const HISTORY: RecruitingSource['history'] = [
  {
    generation: 4,
    steps: [
      { id: 'core', start: '2026-08-18', end: '2026-08-31' },
      { id: 'general', start: '2026-09-03', end: '2026-09-10' },
      { id: 'ot', start: '2026-10-15' },
    ],
  },
  { generation: 3, steps: [{ id: 'general', start: '2025-08-01', end: '2025-08-10' }] },
]

const data = (cur: Partial<RecruitingCurrent> = {}): RecruitingSource => ({
  current: { generation: 5, channel: CHANNEL, ...cur },
  history: HISTORY,
})

const OPEN = { opensAt: '2027-08-20', deadline: '2027-09-05', applyUrl: 'https://forms.gle/example' }

describe('recruitStatus: 날짜로 정하는 모집 상태', () => {
  it('unscheduled: 날짜가 없으면 일정 미정 + 지난 모집 시기', () => {
    const s = recruitStatus('2026-10-18', data())
    expect(s).toMatchObject({ state: 'unscheduled', generation: 5, channelUrl: CHANNEL, lastGeneration: 4, lastWindow: '2026.08~09' })
    expect(s.opensAt).toBeUndefined()
    expect(s.daysLeft).toBeUndefined()
  })

  it('unscheduled: JSON 의 빈 칸(null)도 없는 것으로 본다', () => {
    const empty = { opensAt: null, deadline: null, applyUrl: null }
    expect(recruitStatus('2026-10-18', data(empty)).state).toBe('unscheduled')
    expect(recruitingProblems({ generation: 5, channel: CHANNEL, ...empty })).toEqual([])
  })

  it('soon: 열리기 전에는 열리는 날까지 남은 날', () => {
    const s = recruitStatus('2027-08-15', data(OPEN))
    expect(s).toMatchObject({ state: 'soon', opensAt: '2027-08-20', deadline: '2027-09-05', daysLeft: 5 })
  })

  it('open: 여는 날 당일부터 모집 중, 남은 날은 마감일까지', () => {
    expect(recruitStatus('2027-08-20', data(OPEN))).toMatchObject({ state: 'open', daysLeft: 16, applyUrl: OPEN.applyUrl })
  })

  it('open: 마감일 당일까지 모집 중 (D-day = 0)', () => {
    expect(recruitStatus('2027-09-05', data(OPEN))).toMatchObject({ state: 'open', daysLeft: 0 })
  })

  it('ended: 마감 다음 날부터', () => {
    const s = recruitStatus('2027-09-06', data(OPEN))
    expect(s.state).toBe('ended')
    expect(s.daysLeft).toBeUndefined()
  })

  it('마감일이 없으면 열린 뒤로 계속 모집 중', () => {
    expect(recruitStatus('2028-01-01', data({ opensAt: '2027-08-20' }))).toMatchObject({ state: 'open', daysLeft: undefined })
  })

  it('opensAt 없이 deadline 만 있으면 이미 열린 모집으로 본다', () => {
    expect(recruitStatus('2027-09-01', data({ deadline: '2027-09-05' })).state).toBe('open')
    expect(recruitStatus('2027-09-06', data({ deadline: '2027-09-05' })).state).toBe('ended')
  })

  it('Date 는 한국 날짜로 바꿔 본다 (UTC 로는 전날 밤)', () => {
    // 2027-08-19T15:30Z = 한국 2027-08-20 00:30 → 여는 날
    expect(recruitStatus(new Date('2027-08-19T15:30:00Z'), data(OPEN)).state).toBe('open')
    expect(recruitStatus(new Date('2027-08-19T14:30:00Z'), data(OPEN)).state).toBe('soon')
  })

  it('틀린 칸은 없는 것으로 본다: 없는 날 · 거꾸로 된 마감 · https 가 아닌 지원서 주소', () => {
    expect(recruitStatus('2027-08-25', data({ opensAt: '2027-02-30' })).state).toBe('unscheduled')
    const reversed = recruitStatus('2027-08-25', data({ opensAt: '2027-08-20', deadline: '2027-08-01' }))
    expect(reversed).toMatchObject({ state: 'open', deadline: undefined })
    expect(recruitStatus('2027-08-25', data({ ...OPEN, applyUrl: 'forms.gle/x' })).applyUrl).toBeUndefined()
  })
})

describe('serverRecruitStatus: 서버의 현재 모집(API-RCT-001)으로 정하는 상태 (VITE_APPLY_FORM=live)', () => {
  const server = (cur: Partial<ServerRecruitment> = {}): ServerRecruitment => ({
    cohort: 5,
    applyState: 'OPEN',
    applyStartAt: '2027-03-02T00:00:00+09:00',
    applyEndAt: '2027-03-15T23:59:59+09:00',
    ...cur,
  })

  it('상태는 서버 applyState 를 따른다: 기기 날짜가 기간 밖이어도 서버가 OPEN 이면 모집 중', () => {
    const s = serverRecruitStatus(server(), '2027-02-20', data(OPEN))
    expect(s).toMatchObject({ state: 'open', generation: 5, opensAt: '2027-03-02', deadline: '2027-03-15', daysLeft: 23 })
    // recruiting.json 의 바깥 지원서 주소는 쓰지 않는다 (사이트 안 지원서)
    expect(s.applyUrl).toBeUndefined()
    expect(applyTarget(s, true)).toEqual({ href: APPLY_PATH, external: false })
  })

  it('기수는 서버의 cohort, 소식 채널 · 지난 모집은 recruiting.json', () => {
    expect(serverRecruitStatus(server({ cohort: 6 }), '2027-03-05', data())).toMatchObject({ generation: 6, channelUrl: CHANNEL, lastGeneration: 4, lastWindow: '2026.08~09' })
  })

  it('BEFORE_START → soon (열리는 날까지 남은 날) · ENDED → ended', () => {
    expect(serverRecruitStatus(server({ applyState: 'BEFORE_START' }), '2027-02-27', data())).toMatchObject({ state: 'soon', opensAt: '2027-03-02', daysLeft: 3 })
    const ended = serverRecruitStatus(server({ applyState: 'ENDED' }), '2027-03-16', data())
    expect(ended).toMatchObject({ state: 'ended', deadline: '2027-03-15' })
    expect(ended.daysLeft).toBeUndefined()
  })

  it('CLOSED_MANUALLY → ended, 일찍 닫았으니 정해 둔 마감일은 비운다', () => {
    const s = serverRecruitStatus(server({ applyState: 'CLOSED_MANUALLY' }), '2027-03-10', data())
    expect(s.state).toBe('ended')
    expect(s.deadline).toBeUndefined()
  })

  it('NOT_PUBLISHED · 모르는 값 · 회차 없음(null) → unscheduled (기간 외 문구)', () => {
    expect(serverRecruitStatus(server({ applyState: 'NOT_PUBLISHED' }), '2027-03-05', data()).state).toBe('unscheduled')
    expect(serverRecruitStatus(server({ applyState: 'PAUSED' }), '2027-03-05', data()).state).toBe('unscheduled')
    expect(serverRecruitStatus(null, '2027-03-05', data())).toMatchObject({ state: 'unscheduled', generation: 5 })
  })

  it('열리는 날을 모르는 BEFORE_START 는 언제 열린다고 말하지 않는다', () => {
    expect(serverRecruitStatus(server({ applyState: 'BEFORE_START', applyStartAt: null }), '2027-02-27', data()).state).toBe('unscheduled')
  })

  it('날짜는 한국 날짜로 읽고, 남은 날은 0 아래로 내려가지 않는다', () => {
    // 2027-03-15T15:30Z = 한국 3월 16일 00:30
    expect(serverRecruitStatus(server({ applyEndAt: '2027-03-15T15:30:00Z' }), '2027-03-10', data()).deadline).toBe('2027-03-16')
    // 기기 날짜가 마감일보다 하루 늦어도(시계가 틀림) 서버가 OPEN 이면 D-day
    expect(serverRecruitStatus(server(), '2027-03-16', data())).toMatchObject({ state: 'open', daysLeft: 0 })
  })
})

describe('recruitingProblems: 운영진이 적은 칸 검사', () => {
  it('맞는 칸이면 빈 목록', () => {
    expect(recruitingProblems({ generation: 5, channel: CHANNEL, ...OPEN })).toEqual([])
  })

  it('틀린 칸마다 한 줄', () => {
    const p = recruitingProblems({ generation: 5, channel: CHANNEL, opensAt: '2027-9-1', deadline: '2027-08-01', applyUrl: 'http://x' })
    expect(p).toHaveLength(2)
    expect(recruitingProblems({ generation: 5, channel: CHANNEL, opensAt: '2027-09-10', deadline: '2027-09-01' })).toEqual(['deadline 이 opensAt 보다 앞입니다'])
  })

  it('실제 recruiting.json 에 틀린 곳이 없다', () => {
    expect(recruitingProblems(recruitingJson.current as RecruitingCurrent)).toEqual([])
  })
})

describe('lastWindowOf: 지난 모집 시기', () => {
  it('가장 큰 기수의 OT 를 뺀 단계로 (배열 순서와 상관없이)', () => {
    expect(lastWindowOf([...HISTORY].reverse())).toEqual({ generation: 4, label: '2026.08~09' })
  })

  it('같은 달 · 해를 넘는 기간 · 기록 없음', () => {
    expect(lastWindowOf([{ generation: 1, steps: [{ id: 'a', start: '2026-03-02', end: '2026-03-09' }] }]).label).toBe('2026.03')
    expect(lastWindowOf([{ generation: 1, steps: [{ id: 'a', start: '2026-12-20', end: '2027-01-09' }] }]).label).toBe('2026.12~2027.01')
    expect(lastWindowOf([])).toEqual({})
    expect(lastWindowOf([{ generation: 2, steps: [{ id: 'ot', start: '2026-09-15' }] }])).toEqual({ generation: 2 })
  })

  it('실제 콘텐츠: 지난 모집은 4기 2026.08~09', () => {
    const s = recruitStatus('2026-10-18')
    expect(s.lastGeneration).toBe(4)
    expect(s.lastWindow).toBe('2026.08~09')
  })
})
