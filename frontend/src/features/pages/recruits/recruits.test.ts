import { describe, expect, it } from 'vitest'
import { FAQS, PUBLIC_PROJECTS } from '@/content'
import type { RecruitStatus } from '@/content/recruitingStatus'
import { faqGroupOf, faqIdFromHash, groupFaqs } from './faqGroups'
import { PARTS, partExamples, projectsUsing } from './parts'
import { shareUrl } from './share'
import { statusView } from './status'

describe('네 파트: 지난 프로젝트 예', () => {
  const p = (id: string, stack: string[], extra: Record<string, unknown> = {}) => ({ id, name: id, program: 'x', year: 2025, status: 'done' as const, stack, ...extra })

  it('기술이 하나라도 맞는 끝난 프로젝트만, 표지가 있는 것 먼저', () => {
    const list = [p('a', ['React']), p('b', ['react'], { cover: { src: 'x' } }), p('c', ['Go']), p('d', ['React'], { status: 'in-progress' })]
    expect(projectsUsing(list as never, ['React']).map((x) => x.id)).toEqual(['b', 'a'])
    expect(projectsUsing(list as never, [])).toEqual([])
  })

  it('표지 중에서는 정사각에 가까운 로고 → 가로로 긴 글자 로고 → 화면 캡처 순 (40px 아이콘 줄에서 알아볼 수 있게)', () => {
    const cover = (kind: string, width: number, height: number) => ({ cover: { src: 'x', kind, width, height } })
    const list = [p('screen', ['React'], cover('screen', 960, 600)), p('wide', ['React'], cover('logo', 640, 182)), p('square', ['React'], { ...cover('logo', 480, 480), year: 2024 })]
    expect(projectsUsing(list as never, ['React']).map((x) => x.id)).toEqual(['square', 'wide', 'screen'])
  })

  it('앞 파트에서 보인 이름은 되도록 피하고, 예가 없는 파트는 빠진다', () => {
    const list = [p('ab', ['React', 'Go']), p('a2', ['React']), p('b2', ['Go'])]
    const ex = partExamples(list as never, [
      { id: 'frontend', techs: ['React'] },
      { id: 'backend', techs: ['Go'] },
      { id: 'design', techs: [] },
    ], 1)
    expect(ex.frontend?.shown.map((x) => x.id)).toEqual(['a2'])
    expect(ex.backend?.shown.map((x) => x.id)).toEqual(['ab'])
    expect(ex.backend?.total).toBe(2)
    expect(ex.design).toBeUndefined()
  })

  it('실제 콘텐츠: 개발 세 파트는 예가 있고, Product Design 은 칸을 숨긴다', () => {
    const ex = partExamples(PUBLIC_PROJECTS, PARTS)
    expect(Object.keys(ex).sort()).toEqual(['ai', 'backend', 'frontend'])
    for (const part of PARTS) expect(part.role.endsWith('니다.'), part.id).toBe(true)
  })
})

describe('모집 상태 문구', () => {
  const base: RecruitStatus = { state: 'unscheduled', generation: 5, channelUrl: 'https://www.instagram.com/x/', lastWindow: '2026.08~09', lastGeneration: 4 }
  const H = '@gdg.donggukuniv'

  it('unscheduled: 지난 모집 시기 + 인스타그램', () => {
    const v = statusView(base, '2026-10-18', H)
    expect(v.title).toBe('5기 모집은 아직 열리지 않았습니다')
    expect(v.lines).toEqual(['지난 4기는 2026.08~09에 모집했습니다.', `열리면 인스타그램 ${H}에 알립니다.`])
    expect(v.primary).toBe('channel')
    expect(v.dday).toBeUndefined()
  })

  it('soon: MM.DD에 열립니다 + D-n', () => {
    const v = statusView({ ...base, state: 'soon', opensAt: '2027-08-20', deadline: '2027-09-05', daysLeft: 5 }, '2027-08-15', H)
    expect(v.title).toBe('5기 모집은 08.20에 열립니다')
    expect(v.dday?.label).toBe('D-5')
    expect(v.lines[0]).toBe('08.20(금)부터 09.05(일)까지 지원서를 받습니다.')
    expect(v.primary).toBe('channel')
  })

  it('open: 모집 중 · MM.DD 마감 + 지원서 쓰기 (주소가 없으면 소식 받기)', () => {
    const open: RecruitStatus = { ...base, state: 'open', opensAt: '2027-08-20', deadline: '2027-09-05', applyUrl: 'https://forms.gle/x', daysLeft: 2 }
    const v = statusView(open, '2027-09-03', H)
    expect([v.title, v.titleSub]).toEqual(['5기 모집 중', '09.05 마감'])
    expect(v.dday?.label).toBe('D-2')
    expect(v.primary).toBe('apply')
    expect(v.lines).toEqual(['09.05(일)까지 지원서를 받습니다.'])
    const noUrl = statusView({ ...open, applyUrl: undefined }, '2027-09-03', H)
    expect(noUrl.primary).toBe('channel')
    expect(noUrl.lines[1]).toContain('모집 공지')
    expect(statusView({ ...open, deadline: '2027-09-03' }, '2027-09-03', H).dday?.label).toBe('D-day')
  })

  it('ended: 마감됐습니다', () => {
    const v = statusView({ ...base, state: 'ended', deadline: '2027-09-05' }, '2027-09-10', H)
    expect(v.title).toBe('5기 모집이 마감됐습니다')
    expect(v.primary).toBe('channel')
    expect(v.dday).toBeUndefined()
  })

  it('해가 다르면 날짜에 연도를 붙이고, 문장은 모두 ~니다.', () => {
    const v = statusView({ ...base, state: 'soon', opensAt: '2027-03-02' }, '2026-12-30', H)
    expect(v.title).toBe('5기 모집은 2027.03.02에 열립니다')
    for (const st of ['unscheduled', 'soon', 'open', 'ended'] as const) {
      const lines = statusView({ ...base, state: st, opensAt: '2027-03-02', deadline: '2027-03-09' }, '2027-03-05', H).lines
      for (const l of lines) expect(l, `${st}: ${l}`).toMatch(/니다\.$/)
    }
  })
})

describe('자주 묻는 질문 묶음', () => {
  it('지원 · 활동으로 빠짐없이 나뉘고, 지원 묶음은 모집 시기부터', () => {
    const g = groupFaqs(FAQS)
    expect(g.apply.length + g.activity.length).toBe(FAQS.length)
    expect(g.apply.length).toBeGreaterThan(0)
    expect(g.activity.length).toBeGreaterThan(0)
    expect(g.apply[0].id).toBe('when-recruit')
  })

  it('모르는 질문은 활동으로, 주소에서 질문 id 를 읽는다', () => {
    expect(faqGroupOf('who')).toBe('apply')
    expect(faqGroupOf('new-question')).toBe('activity')
    expect(faqIdFromHash('#faq-who')).toBe('who')
    expect(faqIdFromHash('#faq')).toBeNull()
  })
})

describe('공유 주소', () => {
  const loc = { origin: 'https://gdg.example', pathname: '/recruits', search: '' }
  it('섹션 표시(#faq)는 빼고, hash 주소 미리보기는 경로를 남긴다', () => {
    expect(shareUrl({ ...loc, hash: '#faq' })).toBe('https://gdg.example/recruits')
    expect(shareUrl({ ...loc, hash: '' })).toBe('https://gdg.example/recruits')
    expect(shareUrl({ ...loc, pathname: '/', hash: '#/recruits' })).toBe('https://gdg.example/#/recruits')
    expect(shareUrl({ ...loc, pathname: '/', hash: '#/recruits#faq-who' })).toBe('https://gdg.example/#/recruits')
  })
})
