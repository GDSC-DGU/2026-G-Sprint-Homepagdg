import { describe, expect, it } from 'vitest'
import { SEARCH_PAGES, SEARCH_TRIES } from '@/content/search'
import { buildArchive } from '@/data/snapshot/snapshotRepositories'
import type { SearchHit } from '@/domain/types'
import { rankDocs } from '@/services/search/keywordSearch'
import { firstCount, groupHits, kindOf } from './searchGroups'

const hit = (id: string, score: number): SearchHit => ({ doc: { id, place: 'projects', title: id, meta: '', keywords: '' }, score })

describe('검색 결과 묶기', () => {
  it('종류별로 묶고, 가장 잘 맞는 결과가 있는 묶음이 먼저', () => {
    const groups = groupHits([hit('event-a', 4), hit('project-b', 3), hit('event-c', 2), hit('faq-d', 3)])
    expect(groups.map((g) => [g.kind, g.hits.length])).toEqual([
      ['event', 2],
      ['project', 1],
      ['faq', 1],
    ])
    expect(groupHits([])).toEqual([])
  })

  it("'세미나'처럼 묶음 이름을 그대로 찾으면 그 묶음이 맨 앞", () => {
    expect(groupHits([hit('event-a', 4), hit('seminar-b', 1)], '세미나')[0].kind).toBe('seminar')
  })

  it('모르는 id 는 행사로', () => {
    expect(kindOf('something')).toBe('event')
    expect(kindOf('page-about')).toBe('page')
  })

  it('여섯 개까지는 다, 더 많으면 다섯 개', () => {
    expect([0, 3, 6, 7, 104].map(firstCount)).toEqual([0, 3, 6, 5, 5])
  })
})

describe('추천 검색어 · 페이지', () => {
  it('추천 검색어는 모두 결과가 있다', () => {
    const docs = buildArchive()
    for (const q of SEARCH_TRIES) expect(rankDocs(docs, q).length, q).toBeGreaterThan(0)
  })
  it('페이지 id 는 겹치지 않고 사이트 안 주소로 간다', () => {
    expect(new Set(SEARCH_PAGES.map((p) => p.id)).size).toBe(SEARCH_PAGES.length)
    for (const p of SEARCH_PAGES) expect(p.to).toMatch(/^\/[a-z]/)
  })
})
