import { useCallback, useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { pageSizes } from '../ui'

/**
 * 관리자 목록 화면(팀원 찾기 · 소식 · 프로젝트)이 같이 쓰는 작은 훅: 고른 줄 · 쪽 맞추기 · 삭제 뒤 초점.
 */
const EMPTY: ReadonlyMap<string, unknown> = new Map<string, unknown>()

/**
 * 표에서 고른 줄. 목록(탭 · 거르기 · 검색)이 바뀌면 비우고, 쪽을 넘기는 동안은 남는다.
 * 다른 쪽에서 고른 것을 잊고 지우는 일이 없게, 고른 개수는 선택 줄에 · 이름은 삭제 확인 팝업에 보인다.
 */
export function useSelection<T>(listKey: string, idOf: (row: T) => string) {
  const none = () => EMPTY as ReadonlyMap<string, T>
  const [state, setState] = useState<{ key: string; rows: ReadonlyMap<string, T> }>({ key: listKey, rows: none() })
  const rows = state.key === listKey ? state.rows : none()
  const put = (list: Iterable<T>) => setState({ key: listKey, rows: new Map([...list].map((r) => [idOf(r), r])) })
  return {
    rows: [...rows.values()],
    selected: new Set(rows.keys()) as ReadonlySet<string>,
    /** 표가 넘긴 고른 id 를 지금 쪽의 줄에 맞춘다 (다른 쪽에서 고른 것은 그대로) */
    change: (ids: ReadonlySet<string>, visible: readonly T[]) => {
      const next = new Map(rows)
      for (const r of visible)
        if (ids.has(idOf(r))) next.set(idOf(r), r)
        else next.delete(idOf(r))
      put(next.values())
    },
    put,
    clear: () => setState({ key: listKey, rows: none() }),
  }
}

/** 글 · 댓글 줄의 id (useSelection 에 넘긴다) */
export const rowId = (r: { id: string }) => r.id

/** 한 쪽에 볼 개수 (주소의 size). 고를 수 있는 값이 아니면 처음 값 */
export const pageSizeOf = (raw: number, first: number): number => (pageSizes(first).includes(raw) ? raw : first)

/** 쪽 번호가 데이터 범위를 벗어났으면(마지막 쪽을 다 지움) 주소를 맞춘다. served 는 새로 받은 데이터의 쪽 (이전 쪽을 잠시 보여 주는 동안은 undefined) */
export function useClampPage(key: string, page: number, served: number | undefined, set: (patch: Record<string, number>) => void) {
  useEffect(() => {
    if (served !== undefined && served !== page) set({ [key]: served })
  }, [key, page, served, set])
}

/** 삭제가 끝나고 목록을 다시 받으면 그 목록 제목으로 초점 (지운 행의 버튼이 사라져 초점을 잃지 않게) */
export function useFocusAfterRefetch(fetching: boolean) {
  const pending = useRef(false)
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (pending.current && !fetching) {
      pending.current = false
      ref.current?.focus()
    }
  }, [fetching])
  return { ref, request: () => (pending.current = true) }
}

/**
 * 대시보드 · 작성 화면에서 연 줄(?post= · ?comment=): 목록에 보이면 처음 한 번 그 줄로 스크롤하고 이름 버튼에 초점.
 * 돌려주는 함수로 줄마다 이름 버튼을 이어 준다: <RowTitle buttonRef={rowRef(p.id)} />
 */
export function useHighlight(id: string, rows: readonly { id: string }[] | undefined) {
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const done = useRef('')
  useEffect(() => {
    if (!id || done.current === id || !rows?.some((r) => r.id === id)) return
    done.current = id
    const el = buttons.current.get(id)
    el?.scrollIntoView({ block: 'center' })
    el?.focus({ preventScroll: true })
  }, [id, rows])
  return useCallback(
    (rowId: string) => (el: HTMLButtonElement | null) => {
      if (el) buttons.current.set(rowId, el)
      else buttons.current.delete(rowId)
    },
    [],
  )
}

/**
 * 쪽 · 거르기를 바꾸는 동안 이전 목록을 흐리게 남겨 둔다 (TanStack Query 의 keepPreviousData 와 같은 일).
 * keepPreviousData 를 가져오면 공개 페이지 첫 JS 에 이름 하나가 더 붙어서 같은 함수를 여기 둔다.
 */
export const keepPrevious = <T>(previous: T | undefined): T | undefined => previous

/** 이 폭보다 좁으면 덜 중요한 칸을 접어 이름 아래 한 줄로 옮긴다 (사이드바 옆에서도 [삭제] 가 가로로 넘기지 않고 보이게) */
export const useCompactTable = (below: number) => useMediaQuery(`(max-width: ${below - 0.02}px)`)
