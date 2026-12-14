import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { ApplicationSort, Stage, StageResult } from '../data/recruit/applications'
import type { ApplicantResult } from '../data/recruit/types'
import { adminPath } from '../screens'
import type { BadgeTone } from '../ui'

/**
 * 모집 관리 화면이 같이 쓰는 작은 훅 · 함수: 처리 중 표시 · 팝업 상태 · 목록 상태(주소) · 표기.
 * (부품은 badges.tsx: 이 파일은 부품을 내보내지 않는다 — 개발 중 빠른 새로 고침이 되게)
 */

/**
 * 모집 관리 화면이 같이 쓰는 작은 것: 처리 중 표시 · 팝업 상태 · 목록 상태(주소) · 상태 배지.
 */

/**
 * 저장 · 발송 같은 한 번의 요청 + 처리 중 표시. TanStack Query 의 useMutation 대신 쓴다:
 * 관리자 코드가 useMutation 을 부르면 react-query 공통 부분이 공개 페이지와 같이 받는 새 파일로 떨어져 공개 페이지 첫 JS 가 늘어난다
 * (게시판 구역 NOTES). 저장 뒤 목록 새로 고침은 store 알림이 한다.
 */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false)
  const run = async (...args: A): Promise<R> => {
    setPending(true)
    try {
      return await fn(...args)
    } finally {
      setPending(false)
    }
  }
  return { run, pending }
}

/** 쪽 · 거르기를 바꾸는 동안 이전 목록을 흐리게 남겨 둔다 (keepPreviousData 와 같은 일, 공개 페이지 JS 를 늘리지 않게 직접) */
export const keepPrevious = <T,>(previous: T | undefined): T | undefined => previous

/** 팝업 하나의 상태: 무엇을 열었는지 + 열림. key 는 열 때마다 새로 (안의 입력값을 처음으로) */
export type Opened<T> = { value: T; open: boolean; key: number } | null
export function useOpened<T>() {
  const [state, setState] = useState<Opened<T>>(null)
  const seq = useRef(0)
  return {
    state,
    open: useCallback((value: T) => setState({ value, open: true, key: ++seq.current }), []),
    close: useCallback(() => setState((x) => (x ? { ...x, open: false } : x)), []),
  }
}

// ── 지원자 목록 상태 (주소에 둔다: 상세에서 [목록으로] 시 전형 · 결과 · 검색어 · 정렬 · 페이지 유지) ──

export type ResultFilter = 'all' | StageResult
const RESULT_PARAM: Partial<Record<string, StageResult>> = { pending: 'PENDING', pass: 'PASS', fail: 'FAIL' }
const SORT_PARAM: Partial<Record<string, ApplicationSort>> = { score: 'aiScore', name: 'name' }

/** ?stage=interview&result=pass&track=FE&q=&sort=score&page=2 (회차 ?rid= 는 useRound 가 읽는다) */
export function useApplicationListParams() {
  const [params, setParams] = useSearchParams()
  const stage: Stage = params.get('stage') === 'interview' ? 'INTERVIEW' : 'DOCUMENT'
  const result: ResultFilter = RESULT_PARAM[params.get('result') ?? ''] ?? 'all'
  const track = params.get('track') ?? ''
  const q = params.get('q') ?? ''
  const sort: ApplicationSort = SORT_PARAM[params.get('sort') ?? ''] ?? 'submittedAt'
  const pageRaw = Number(params.get('page'))
  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1
  const set = useCallback(
    (patch: Partial<{ stage: Stage; result: ResultFilter; track: string; q: string; sort: ApplicationSort; page: number }>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          const put = (k: string, v: string | null) => (v ? next.set(k, v) : next.delete(k))
          if (patch.stage !== undefined) put('stage', patch.stage === 'INTERVIEW' ? 'interview' : null)
          if (patch.result !== undefined) put('result', patch.result === 'all' ? null : patch.result.toLowerCase())
          if (patch.track !== undefined) put('track', patch.track || null)
          if (patch.q !== undefined) put('q', patch.q || null)
          if (patch.sort !== undefined) put('sort', patch.sort === 'aiScore' ? 'score' : patch.sort === 'name' ? 'name' : null)
          if (patch.page !== undefined) put('page', patch.page > 1 ? String(patch.page) : null)
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )
  return { stage, result, track, q, sort, page, set, search: params.toString() }
}

/** 상세 → 목록으로: 목록에서 들어올 때 넘긴 주소 뒷부분을 붙인다 */
export const applicantsHref = (search?: string | null) => (search ? `${adminPath.applicants}?${search}` : adminPath.applicants)
export interface ApplicantLinkState {
  listSearch?: string
}

/** '/admin/recruit/applicants/ap-01' → 'ap-01' (useParams 를 쓰면 공개 페이지 공통 파일이 커져서 주소에서 직접 읽는다) */
export function applicantIdFromPath(pathname: string): string | null {
  const m = /^\/admin\/recruit\/applicants\/([^/?#]+)\/?$/.exec(pathname)
  if (!m) return null
  try {
    return decodeURIComponent(m[1])
  } catch {
    return null
  }
}

// ── 상태 배지 (글자 + 모양, 색만으로 말하지 않는다) ──

/** 전형 결과 (새 명세) */
export const STAGE_RESULT_TONE: Record<StageResult, BadgeTone> = { PENDING: 'pending', PASS: 'success', FAIL: 'danger' }

/** 예전 명세 결과 (메일 발송 · 합격자 등록 팝업이 옮겨 갈 때까지) */
export const RESULT_TONE: Record<ApplicantResult, BadgeTone> = {
  미정: 'pending',
  '서류 합격': 'success',
  '서류 불합격': 'danger',
  '면접 불합격': 'danger',
  '최종 합격': 'success',
}

/** 처리자 · 시각 한 줄 */
export const kstShort = (iso: string) => {
  const t = new Date(Date.parse(iso) + 9 * 3_600_000)
  return `${String(t.getUTCMonth() + 1).padStart(2, '0')}.${String(t.getUTCDate()).padStart(2, '0')} ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`
}

/**
 * 작성 중인 내용이 있으면 탭 닫기 · 새로고침 전에 브라우저가 한 번 묻는다.
 * 사이드바로 옮기는 것은 막지 않는다 (useBlocker 를 쓰면 공개 페이지 공통 파일이 커진다, docs/ADMIN.md '번들').
 */
export function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])
}

/** 화면 읽기에만 들리는 알림 한 줄 (순서 바꾸기 · 상태 변화). 같은 문장을 다시 말할 수 있게 번호를 붙여 새로 그린다 */
export function useAnnouncer() {
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null)
  const say = useCallback((text: string) => setMsg((m) => ({ text, n: (m?.n ?? 0) + 1 })), [])
  const node = (
    <p className="visually-hidden" role="status" aria-live="polite">
      {msg && <span key={msg.n}>{msg.text}</span>}
    </p>
  )
  return { say, node }
}
