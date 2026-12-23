import { describe, expect, it } from 'vitest'
import { SPRINT } from '@/config/site'
import { CHAPTER, EVENTS, FAQS, GENERATIONS } from '@/content'
import { GLOSSARY } from '@/content/glossary'
import { sprintSteps } from './sprint'

const STEPS = [
  { label: '킥오프', date: '2026-10-13' },
  { label: '중간 발표', date: '2026-10-27' },
  { label: '개발', date: '2026-11-03', endDate: '2027-01-08' },
  { label: '데모데이', date: '2027-01-22' },
]
const states = (today: string) => sprintSteps(STEPS, today).map((s) => s.state)

describe('G-Sprint 단계 줄', () => {
  it('지난 단계 done, 다음 하나만 next. 그날 당일은 아직 지나지 않았다', () => {
    expect(states('2026-09-01')).toEqual(['next', 'later', 'later', 'later'])
    expect(states('2026-10-27')).toEqual(['done', 'next', 'later', 'later'])
    expect(states('2027-01-22')).toEqual(['done', 'done', 'done', 'next'])
    expect(states('2027-01-23')).toEqual(['done', 'done', 'done', 'done'])
  })

  it('여러 날 하는 단계는 마지막 날까지 지금 단계', () => {
    expect(states('2026-12-23')).toEqual(['done', 'done', 'next', 'later'])
    expect(states('2027-01-09')).toEqual(['done', 'done', 'done', 'next'])
    expect(sprintSteps(STEPS, '2026-12-23').map((s) => s.when)).toEqual(['10월\u00a013일', '10월\u00a027일', '11월\u00a03일~1월\u00a08일', '1월\u00a022일'])
  })
})

describe('G-Sprint 실제 데이터', () => {
  it('chapter.json 과 SPRINT 의 데모데이가 같다', () => {
    expect(CHAPTER.sprint.demoDay).toBe(SPRINT.demoDay)
    expect(sprintSteps(SPRINT.steps, '2026-10-18').find((s) => s.state === 'next')?.label).toBe('중간 발표')
  })

  // 2026-12-22 에 데모데이를 옮길 때 아래 문장들이 옛 날짜로 남았다: 날짜를 또 바꾸면 여기서 걸린다
  it('글 속의 4기 데모데이 날짜도 SPRINT 와 같다 (일정, 기수 기록, 용어, 자주 묻는 질문)', () => {
    const [y, m, d] = SPRINT.demoDay.split('-')
    const dotted = `${y}.${m}.${d}`
    expect(EVENTS.find((e) => e.id === '4th-demo-day')?.date).toBe(SPRINT.demoDay)
    expect(GENERATIONS.find((g) => g.n === 4)?.highlights?.some((h) => h.includes(`데모데이 ${dotted}`))).toBe(true)
    expect(GLOSSARY['demo-day'].long).toContain(dotted)
    expect(FAQS.find((f) => f.id === 'g-sprint')?.a).toContain(`${y}년 ${Number(m)}월 ${Number(d)}일`)
  })
})
