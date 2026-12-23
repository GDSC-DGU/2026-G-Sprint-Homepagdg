import { SEARCH_KINDS } from '@/content/search'
import type { SearchHit } from '@/domain/types'

export type HitKind = keyof typeof SEARCH_KINDS
const ORDER = Object.keys(SEARCH_KINDS) as HitKind[]

/** 'seminar-x' → 'seminar'. 모르는 id 는 행사로 본다 */
export function kindOf(id: string): HitKind {
  const head = id.split('-')[0] as HitKind
  return ORDER.includes(head) ? head : 'event'
}

export interface HitGroup {
  kind: HitKind
  hits: SearchHit[]
}

/**
 * 결과를 종류별로 묶는다 (DOM 없음, searchGroups.test.ts).
 * 묶음 순서: 검색어와 이름이 같은 묶음('세미나') → 가장 잘 맞는 결과가 있는 묶음 → 정한 순서. 묶음 안은 점수 순서 그대로.
 */
export function groupHits(hits: readonly SearchHit[], q = ''): HitGroup[] {
  const groups = new Map<HitKind, HitGroup>()
  const best = new Map<HitKind, number>()
  for (const hit of hits) {
    const kind = kindOf(hit.doc.id)
    const g = groups.get(kind) ?? { kind, hits: [] }
    groups.set(kind, g)
    g.hits.push(hit)
    best.set(kind, Math.max(best.get(kind) ?? 0, hit.score))
  }
  const named = (g: HitGroup) => Number(SEARCH_KINDS[g.kind] === q.trim())
  return [...groups.values()].sort((a, b) => named(b) - named(a) || (best.get(b.kind) ?? 0) - (best.get(a.kind) ?? 0) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
}

/** 한 묶음에 처음 보이는 수: 여섯 개까지는 다 보이고, 더 많으면 다섯 개와 '전체 보기' */
export const firstCount = (n: number) => (n > 6 ? 5 : n)
