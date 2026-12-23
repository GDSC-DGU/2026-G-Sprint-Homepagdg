import { describe, expect, it } from 'vitest'
import { SEMINARS } from '@/content'
import type { Seminar } from '@/domain/types'
import { findSeminars, matchesSeminar, seminarGenerations, seminarHref, shortDay } from './seminars'

const s = (id: string, date: string, generation: number, title: string, speaker = '발표자'): Seminar => ({ id, date, generation, title, speaker, format: 'pdf', fileUrl: null })
const LIST = [s('a', '2024-01-05', 1, '나를 알려줘, SSE', '강산아'), s('b', '2025-04-03', 2, 'TypeScript, 개발 속도를 높이는 타입의 힘', '이지희'), s('c', '2025-04-03', 2, '리액트컴포넌트패턴', '김태욱'), s('d', '2026-04-10', 3, 'CLAUDE 너 내 동료가 돼라', '공기훈')]

describe('아카이브 세미나', () => {
  it('전체는 최근 발표 먼저, 같은 날은 제목 순', () => {
    expect(seminarGenerations(LIST)).toEqual([3, 2, 1])
    expect(findSeminars(LIST, undefined).map((x) => x.id)).toEqual(['d', 'c', 'b', 'a'])
    expect(findSeminars(LIST, 2).map((x) => x.id)).toEqual(['c', 'b'])
    expect(findSeminars(LIST, 9)).toEqual([])
  })

  it('찾기: 제목 · 발표자, 띄어쓰기 · 대소문자 무시, 고른 기수 안에서', () => {
    expect(matchesSeminar(LIST[1], 'type script')).toBe(true)
    expect(matchesSeminar(LIST[0], '강산')).toBe(true)
    expect(findSeminars(LIST, undefined, 'claude').map((x) => x.id)).toEqual(['d'])
    expect(findSeminars(LIST, 2, 'claude')).toEqual([])
  })

  it('날짜는 짧게', () => {
    expect(shortDay('2026-05-22')).toBe('2026.5.22')
  })

  it('검색 창에서 누르면 그 발표를 찾아 둔 화면', () => {
    const href = seminarHref(LIST[1])
    const p = new URLSearchParams(href.slice('/archive?'.length).split('#')[0])
    expect([p.get('view'), p.get('gen'), p.get('q')]).toEqual(['seminars', '2', LIST[1].title])
    expect(href.endsWith('#archive-views')).toBe(true)
  })

  it('실제 자료: 1~3기 104개, 제목 · 발표자가 비지 않고 자료 주소는 비었거나 https', () => {
    expect(SEMINARS).toHaveLength(104)
    expect(seminarGenerations(SEMINARS)).toEqual([3, 2, 1])
    expect(SEMINARS.every((x) => x.title.trim() && x.speaker.trim())).toBe(true)
    expect(SEMINARS.every((x) => x.fileUrl === null || x.fileUrl.startsWith('https://'))).toBe(true)
  })
})
