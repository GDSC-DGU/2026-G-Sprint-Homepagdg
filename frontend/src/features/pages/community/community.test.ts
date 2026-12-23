import { describe, expect, it } from 'vitest'
import { EVENTS } from '@/content'
import type { ScheduleEvent } from '@/domain/types'
import { dotDate, pageSources } from './pageSources'
import { meetingCycle, regularTime, weekState } from './thisWeek'
import { isRoomCode, splitVenue } from './venue'

const ev = (id: string, date: string, extra: Partial<ScheduleEvent> = {}): ScheduleEvent => ({
  id,
  date,
  title: id,
  kind: 'session',
  place: 'community',
  generation: 4,
  ...extra,
})

describe('splitVenue (호실 안내판)', () => {
  it('건물과 호실을 나눈다', () => {
    expect(splitVenue('정보문화관 P301')).toEqual({ building: '정보문화관', room: 'P301' })
    expect(splitVenue('건국대 공학관 C487')).toEqual({ building: '건국대 공학관', room: 'C487' })
    expect(splitVenue('신공학관 4142')).toEqual({ building: '신공학관', room: '4142' })
    expect(splitVenue('원흥관 PBL실')).toEqual({ building: '원흥관', room: 'PBL실' })
    expect(splitVenue('혜화관 미래융합세미나실')).toEqual({ building: '혜화관', room: '미래융합세미나실' })
  })

  it('호실이 없으면 건물 이름만', () => {
    expect(splitVenue('홍익대')).toEqual({ building: '홍익대' })
    expect(splitVenue('동국대 신공학관')).toEqual({ building: '동국대 신공학관' })
    expect(splitVenue('  정보문화관 ')).toEqual({ building: '정보문화관' })
  })

  it('번호 호실만 숫자 글꼴로', () => {
    expect(isRoomCode('P301')).toBe(true)
    expect(isRoomCode('4142')).toBe(true)
    expect(isRoomCode('PBL실')).toBe(false)
  })

  it('실제 events.json 의 장소는 모두 건물 이름을 남긴다', () => {
    for (const e of EVENTS) if (e.venue) expect(splitVenue(e.venue).building.length).toBeGreaterThan(0)
  })
})

describe('이번 주 (모임 주기)', () => {
  it('오늘부터 다가오는 화요일까지. 화요일에는 오늘 하루', () => {
    expect(meetingCycle('2026-10-17')).toEqual({ from: '2026-10-17', meet: '2026-10-20' }) // 토 → 화
    expect(meetingCycle('2026-10-20')).toEqual({ from: '2026-10-20', meet: '2026-10-20' }) // 화
    expect(meetingCycle('2026-10-21')).toEqual({ from: '2026-10-21', meet: '2026-10-27' }) // 수
  })

  const list = [
    ev('kickoff', '2026-10-13', { kind: 'sprint', place: 'projects' }),
    ev('rest', '2026-10-20', { kind: 'rest' }),
    ev('mid', '2026-10-27', { kind: 'sprint', place: 'projects' }),
    ev('dhdr', '2026-11-02', { kind: 'event' }),
    ev('fin', '2026-12-01'),
  ]

  it('휴회 주: 모이지 않고, 다음 일정은 휴회 뒤 첫 일정', () => {
    const w = weekState(list, '2026-10-17')
    expect(w.status).toBe('rest')
    expect(w.rest?.id).toBe('rest')
    expect(w.meeting).toEqual([])
    expect(w.next?.id).toBe('mid')
  })

  it('모이는 주: 모임 요일 일정과 그다음 일정', () => {
    const w = weekState(list, '2026-10-21')
    expect(w.status).toBe('meet')
    expect(w.meeting.map((e) => e.id)).toEqual(['mid'])
    expect(w.next?.id).toBe('dhdr')
  })

  it('모임 요일에 공개 일정이 없으면 quiet, 그 주의 다른 일정은 others', () => {
    const w = weekState(list, '2026-10-28')
    expect(w.status).toBe('quiet')
    expect(w.meet).toBe('2026-11-03')
    expect(w.others.map((e) => e.id)).toEqual(['dhdr'])
    expect(w.next?.id).toBe('dhdr')
  })

  it('다가오는 일정이 없으면 off', () => {
    expect(weekState(list, '2027-03-01').status).toBe('off')
    expect(weekState([], '2026-10-17').status).toBe('off')
  })

  it('실제 콘텐츠: 2026.10.17 에는 10.20 중간고사 휴회, 다음은 10.27 G-Sprint 중간 발표', () => {
    const w = weekState(EVENTS, '2026-10-17')
    expect(w.status).toBe('rest')
    expect(w.rest?.id).toBe('4th-rest-mid')
    expect(w.next?.id).toBe('4th-sprint-mid')
  })
})

describe('regularTime (정기 세션 시간)', () => {
  it('4기 화요일 세션 · G-Sprint 단계에만 18:00', () => {
    expect(regularTime(ev('a', '2026-10-27', { kind: 'sprint' }))).toBe('18:00')
    expect(regularTime(ev('b', '2026-12-01'))).toBe('18:00')
  })

  it('운영 계획에만 있는 일정(특강 · 데모데이)에는 붙이지 않는다', () => {
    expect(regularTime(ev('plan', '2026-12-01', { source: '4기 운영 계획' }))).toBeNull()
    expect(regularTime(ev('demo', '2026-12-29', { kind: 'sprint', source: '4기 운영 계획' }))).toBeNull()
  })

  it('행사 · 다른 요일 · 다른 기수 · 여러 날 행사에는 붙이지 않는다', () => {
    expect(regularTime(ev('mt', '2026-12-15', { kind: 'event' }))).toBeNull()
    expect(regularTime(ev('mon', '2026-11-02'))).toBeNull()
    expect(regularTime(ev('old', '2025-11-04', { generation: 3 }))).toBeNull()
    expect(regularTime(ev('multi', '2026-10-27', { endDate: '2026-10-28' }))).toBeNull()
  })
})

describe('페이지 끝 출처 한 줄', () => {
  it('갱신 날짜는 요일 없이 점으로', () => {
    expect(dotDate('2026-10-18')).toBe('2026.10.18')
  })

  it('도메인마다 하나, 글 출처는 이름만, 인스타그램 글은 주소와 하나로, 저장소 파일은 뺀다', () => {
    const items = pageSources(
      [
        'https://gdg.community.dev/events/a/',
        ['https://gdg.community.dev/events/b/', 'https://forms.gle/abc'],
        '4기 운영 계획',
        '인스타그램 4기 모집 게시물 (2026.09.03) · D-day 게시물 (2026.09.08~09.10)',
        'https://www.instagram.com/gdg.donggukuniv/',
        '4기 Organizer 이도윤 확인 (2026.10.17): 1기 …',
        'src/content/projects.json stack',
        undefined,
        '4기 운영 계획',
      ],
      { 'gdg.community.dev': 'https://gdg.community.dev/chapter/', 'instagram.com': 'https://www.instagram.com/gdg.donggukuniv/' },
    )
    expect(items.map((it) => [it.label, it.href ?? null])).toEqual([
      ['gdg.community.dev', 'https://gdg.community.dev/chapter/'],
      ['지원서(forms.gle)', 'https://forms.gle/abc'],
      ['4기 운영 계획', null],
      ['인스타그램', 'https://www.instagram.com/gdg.donggukuniv/'],
      ['4기 Organizer 이도윤 확인', null],
    ])
  })
})
