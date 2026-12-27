import { describe, expect, it } from 'vitest'
import { FAQS, PUBLIC_PROJECTS, RECRUITING } from '@/content'
import { RECRUIT_GUIDE, RECRUIT_PARTS, RECRUIT_VOICES } from '@/content/recruits'
import type { RecruitStatus } from '@/content/recruitingStatus'
import { voices } from '@/content/story'
import { stripText } from '@/features/layout/stripText'
import { faqGroupOf, faqIdFromHash, groupFaqs } from './faqGroups'
import { exampleLogo, partExamples } from './partExamples'
import { dotSpan, endContent, endText, heroText, longSpan, recruitFaqs } from './status'
import { readSample, SAMPLE_STATES, sampleStatus } from './view'

const NBSP = '\u00a0'
const H = '@gdg.donggukuniv'
const base: RecruitStatus = { state: 'unscheduled', generation: 5, channelUrl: 'https://www.instagram.com/x/', lastWindow: '2026.08~09', lastGeneration: 4 }
const open: RecruitStatus = { ...base, state: 'open', opensAt: '2027-02-20', deadline: '2027-03-05', deadlineTime: '23:59', daysLeft: 9 }

describe('파트와 지난 프로젝트', () => {
  it('적어 둔 프로젝트가 모두 공개 프로젝트이고, 자를 자리가 그림 안에 있다', () => {
    for (const part of RECRUIT_PARTS.items) {
      expect(partExamples(part, PUBLIC_PROJECTS), part.id).toHaveLength(part.examples.length)
      for (const { example, project } of partExamples(part, PUBLIC_PROJECTS)) {
        const img = exampleLogo(project, example.logo)!
        const [x0, y0, x1, y1] = example.logo.box
        expect(x0 >= 0 && y0 >= 0 && x0 < x1 && y0 < y1, project.id).toBe(true)
        expect(x1 <= img.width! && y1 <= img.height!, `${project.id} ${img.src}`).toBe(true)
      }
    }
  })

  it('같은 프로젝트를 두 파트에 쓰지 않는다', () => {
    const ids = RECRUIT_PARTS.items.flatMap((p) => p.examples.map((e) => e.project))
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('멤버 후기', () => {
  const items = RECRUIT_VOICES.groups.flatMap((g): { id: string; line: string }[] => [...g.items])
  it('회고 아홉 편이 한 번씩 들어가고, 접었을 때의 문장은 그 회고에 있는 그대로다', () => {
    expect(items.map((x) => x.id).sort()).toEqual(voices.map((v) => v.id).sort())
    for (const x of items) {
      const v = voices.find((y) => y.id === x.id)!
      expect(v.headline === x.line || v.quote.includes(x.line), x.id).toBe(true)
    }
  })
})

describe('모집 상태에 따른 문구', () => {
  it('일정 미정', () => {
    const t = heroText(base, 'none')
    expect(t.title).toEqual(['같이 만들고 배울', '5기를 기다립니다'])
    expect(t.lines[0]).toBe('5기 모집은 아직 시작하지 않았습니다.')
    expect(stripText(base)).toBeNull()
  })

  it('서버에 묻는 동안에는 모집 상태를 단정하지 않는다', () => {
    const t = heroText({ ...base, checking: true }, 'form')
    expect(t.title[1]).toBe('5기 지원 안내')
    expect(t.lines.join(' ')).not.toContain('시작하지 않았')
  })

  it('시작 전: 시작하는 날과 마감일', () => {
    const soon: RecruitStatus = { ...base, state: 'soon', opensAt: '2027-02-20', deadline: '2027-03-05' }
    expect(heroText(soon, 'form').title[1]).toBe(`2월${NBSP}20일에 시작합니다`)
    expect(heroText(soon, 'form').lines[0]).toBe(`3월${NBSP}5일까지 지원서를 받습니다.`)
    expect(heroText({ ...soon, deadline: undefined }, 'form').lines[0]).toBe('지원서는 이 페이지에서 받습니다.')
  })

  it('모집 중: 마감 시각은 서버가 알려 줄 때만 쓴다', () => {
    expect(heroText(open, 'form').lines).toEqual([`3월${NBSP}5일(금) 23:59까지 지원할 수 있습니다.`, '마감까지 9일 남았습니다.'])
    expect(endText({ deadline: '2027-03-05' })).toBe(`3월${NBSP}5일(금)`)
    expect(heroText({ ...open, deadline: undefined, daysLeft: undefined }, 'form').lines).toEqual(['지금 지원할 수 있습니다.'])
    expect(heroText(open, 'none').lines[1]).toContain('인스타그램 모집 공지')
    expect(stripText(open)).toBe(`5기 멤버를 3월${NBSP}5일까지 모집합니다`)
  })

  it('마감하는 날', () => {
    const last = { ...open, daysLeft: 0 }
    expect(heroText(last, 'form').title[1]).toBe('오늘 마감합니다')
    expect(heroText(last, 'form').lines[0]).toBe('오늘 23:59까지 제출한 지원서만 접수됩니다.')
    expect(heroText({ ...last, deadlineTime: undefined }, 'outside').lines).toEqual(['오늘까지 제출한 지원서만 접수됩니다.'])
    expect(stripText(last)).toBe('5기 모집을 오늘 마감합니다')
  })

  it('마감한 뒤: 사이트 안 지원서일 때만 이메일로 안내한다고 말한다', () => {
    const ended: RecruitStatus = { ...open, state: 'ended', daysLeft: undefined }
    expect(heroText(ended, 'form').lines[1]).toContain('이메일')
    expect(heroText(ended, 'outside').lines[1]).not.toContain('이메일')
    expect(endContent(ended, 'form', H).title[0]).toBe('다음 모집 소식을')
    expect(stripText(ended)).toBeNull()
  })

  it('채우지 않은 자리({…})가 어느 상태에도 남지 않는다', () => {
    for (const place of ['form', 'outside', 'none'] as const)
      for (const s of SAMPLE_STATES) {
        const st = sampleStatus(base, s, '2027-02-24')
        const all = [...heroText(st, place).title, ...heroText(st, place).lines, ...endContent(st, place, H).title, ...endContent(st, place, H).body, ...recruitFaqs(FAQS, st, place).map((f) => f.a)]
        expect(all.filter((t) => /[{}]|undefined/.test(t)), `${place} ${s}`).toEqual([])
      }
  })

  it('기간 쓰기', () => {
    expect(dotSpan('2027-02-20', '2027-03-05')).toBe('2027.2.20~3.5')
    expect(dotSpan('2026-12-28', '2027-01-03')).toBe('2026.12.28~2027.1.3')
    expect(dotSpan('2026-09-15')).toBe('2026.9.15')
    expect(longSpan(open)).toBe(`2027년 2월${NBSP}20일부터 3월${NBSP}5일 23:59`)
    expect(longSpan({ deadline: '2027-03-05' })).toBe(`2027년 3월${NBSP}5일`)
  })
})

describe('자주 묻는 질문', () => {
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

  it('일정이 정해지면 답이 바뀌고, 평가 방법은 사이트 안 지원서로 모집할 때만', () => {
    const a = (st: RecruitStatus, place: 'form' | 'outside' | 'none', id: string) => recruitFaqs(FAQS, st, place).find((f) => f.id === id)?.a
    expect(a(base, 'form', 'when-recruit')).toContain('아직 정해지지 않았습니다')
    expect(a(open, 'form', 'when-recruit')).toContain('2027년')
    expect(a({ ...open, state: 'ended' }, 'form', 'when-recruit')).toContain('마감했습니다')
    expect(a(open, 'form', 'review')).toContain('AI 채점 점수는 참고만')
    expect(groupFaqs(recruitFaqs(FAQS, open, 'form')).apply.map((f) => f.id)).toEqual(['when-recruit', 'who', 'designer', 'how-to-apply', 'review', 'contact'])
    expect(a(open, 'outside', 'review')).toBeUndefined()
    expect(a(base, 'form', 'review')).toBeUndefined()
  })
})

describe('기준이 되는 기수', () => {
  it('4기 기준으로 적은 문구는 새 기수를 모집한 뒤에 고친다', () => {
    const last = Math.max(...RECRUITING.history.map((h) => h.generation))
    expect(RECRUIT_GUIDE.term.value).toContain(`(${last}기 기준)`)
  })
})

describe('개발 화면의 예시 상태', () => {
  it('개발 화면에서만 읽고, 아는 값만 받는다', () => {
    expect(readSample('last', true)).toBe('last')
    expect(readSample('last', false)).toBeNull()
    expect(readSample('zz', true)).toBeNull()
  })
  it('마감하는 날은 남은 날이 0', () => {
    expect(sampleStatus(base, 'last', '2027-02-24')).toMatchObject({ state: 'open', deadline: '2027-02-24', daysLeft: 0 })
  })
})
