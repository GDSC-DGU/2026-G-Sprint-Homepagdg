import type { AdminCall } from './http'
import type { Page, PageQuery } from './types'

/** 쪽으로 나뉜 응답 (게시판 · 프로젝트: Spring Page 모양, 쪽 번호는 0부터) */
interface PageDto<T> {
  content: T[]
  page: number
  totalElements: number
  totalPages: number
}

/** 서버는 한 번에 100개까지만 준다 */
export const MAX_AT_ONCE = 100

/**
 * 쪽으로 나뉜 목록 받기. 화면은 1부터, API 는 0부터 센다.
 * - 100개가 넘는 pageSize('전부 선택')는 처음부터 나눠 받는다
 * - 줄어든 목록의 뒤쪽을 열면(빈 쪽) 마지막 쪽을 다시 받는다
 */
export async function getPage<D, T>(call: AdminCall, path: string, params: Record<string, string | undefined>, { page = 1, pageSize }: PageQuery & { pageSize: number }, toItem: (d: D) => T): Promise<Page<T>> {
  const at = (n: number, size: number) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
    q.set('page', String(n - 1))
    q.set('size', String(size))
    return call<PageDto<D>>('GET', `${path}?${q}`)
  }
  if (pageSize > MAX_AT_ONCE) {
    const items: D[] = []
    let total = 0
    for (let n = 1, pages = 1; n <= pages && items.length < pageSize; n++) {
      const d = await at(n, MAX_AT_ONCE)
      items.push(...d.content)
      ;[pages, total] = [d.totalPages, d.totalElements]
    }
    return { items: items.slice(0, pageSize).map(toItem), total, page: 1, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
  }
  let d = await at(page, pageSize)
  if (page > d.totalPages && d.totalElements > 0) d = await at(d.totalPages, pageSize)
  return { items: d.content.map(toItem), total: d.totalElements, page: d.totalElements > 0 ? d.page + 1 : 1, pageSize, totalPages: Math.max(1, d.totalPages) }
}
