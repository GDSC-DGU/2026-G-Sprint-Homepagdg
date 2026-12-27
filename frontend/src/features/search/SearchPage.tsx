import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, NavigationType, useNavigationType, useSearchParams } from 'react-router-dom'
import { SEARCH, SEARCH_KINDS, SEARCH_PAGES, SEARCH_TRIES } from '@/content/search'
import { useProjects } from '@/data/queries'
import { useRepositories } from '@/data/useRepositories'
import type { ArchiveDoc, SearchHit } from '@/domain/types'
import { Failed } from '@/features/common/Notice'
import { Highlight } from '@/features/common/Highlight'
import { fill } from '@/features/home/homeData'
import { assetUrl } from '@/features/pages/projects/exhibit'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useToday } from '@/hooks/useToday'
import { useTypedSearch } from '@/hooks/useTypedSearch'
import { excerpt } from '@/lib/text'
import { rankDocs, tokenize } from '@/services/search/keywordSearch'
import { firstCount, groupHits, kindOf, type HitKind } from './searchGroups'
import { isOutside, targetOf } from './searchTarget'
import s from './search.module.css'

export const SEARCH_INPUT_ID = 'site-search'

/** 페이지 이름도 같은 방법으로 찾는다. 장소(place)는 페이지에 쓰지 않는다 */
const PAGE_DOCS: ArchiveDoc[] = SEARCH_PAGES.map((p) => ({ id: p.id, place: 'about', title: p.title, meta: '', summary: p.summary, keywords: `${p.keywords} ${p.summary}` }))
const PAGE_TO = new Map(SEARCH_PAGES.map((p) => [p.id, p.to]))
const QUICK = PAGE_DOCS.filter((d) => SEARCH_PAGES.some((p) => p.id === d.id && p.quick))

/**
 * 검색 (/search?q=…, 2026-12-23 새 디자인). 머리말 돋보기나 Ctrl/⌘ + K 로 온다.
 * 검색어가 없으면 추천 검색어와 바로 가기, 있으면 종류별 결과 (페이지 · 프로젝트 · 세미나 · 행사 · 자주 묻는 질문).
 * - 치는 대로 찾고 검색어를 주소에 둔다: 결과를 보고 뒤로 오면 그대로다
 * - ↓↑ 로 결과 사이를 오간다 (초점이 실제로 옮겨 가서 Enter 로 열린다). 첫 줄에서 ↑ 는 검색 칸으로
 */
export function SearchPage() {
  usePageTitle(SEARCH.title)
  const [params, setParams] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  const { text, type, send, clear } = useTypedSearch(q, (next) => setParams(next ? { q: next } : {}, { replace: true, preventScrollReset: true }))
  const { search } = useRepositories()
  // 관리자에서 등록한 프로젝트가 도착하면 다시 찾는다
  const { dataUpdatedAt } = useProjects()
  const found = useQuery({ queryKey: ['search', q, dataUpdatedAt], queryFn: () => search.search(q), enabled: q !== '', staleTime: 300_000, placeholderData: keepPreviousData })
  const words = useMemo(() => tokenize(q), [q])
  const groups = useMemo(() => (q && found.data ? groupHits([...rankDocs(PAGE_DOCS, q), ...found.data], q) : []), [q, found.data])
  const total = groups.reduce((n, g) => n + g.hits.length, 0)
  const today = useToday()

  // 처음 들어왔을 때만 칸에 초점. 뒤로 돌아왔을 때는 보던 결과를 가리지 않게 (폰 자판) 그대로 둔다
  const inputRef = useRef<HTMLInputElement>(null)
  const came = useNavigationType()
  useEffect(() => {
    if (came !== NavigationType.Pop || !q) inputRef.current?.focus({ preventScroll: true })
    // 들어올 때 한 번
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const put = (next: string) => {
    setParams(next ? { q: next } : {}, { replace: true, preventScrollReset: true })
    inputRef.current?.focus()
  }

  const boxRef = useRef<HTMLDivElement>(null)
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
    const stops = [inputRef.current, ...(boxRef.current?.querySelectorAll<HTMLElement>('a[data-hit]') ?? [])]
    const at = stops.indexOf(document.activeElement as HTMLInputElement)
    if (at < 0) return
    e.preventDefault()
    stops[(at + (e.key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length]?.focus()
  }

  const tries = (
    <section className={s.tries} aria-labelledby="search-tries">
      <h2 id="search-tries">{SEARCH.tries}</h2>
      <div>
        {SEARCH_TRIES.map((t) => (
          <button key={t} type="button" onClick={() => put(t)}>
            {t}
          </button>
        ))}
      </div>
    </section>
  )

  return (
    <div className="container">
      <div ref={boxRef} className={s.search} onKeyDown={onKeyDown}>
        <h1 className="page-title">{SEARCH.title}</h1>
        <form
          role="search"
          className={s.box}
          onSubmit={(e) => {
            e.preventDefault()
            send()
            // 폰에서는 자판을 내려 결과가 보이게
            if (window.matchMedia('(pointer: coarse)').matches) inputRef.current?.blur()
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L21 21" />
          </svg>
          <input ref={inputRef} id={SEARCH_INPUT_ID} type="search" aria-label={SEARCH.placeholder} placeholder={SEARCH.placeholder} value={text} autoComplete="off" enterKeyHint="search" onChange={(e) => type(e.target.value)} />
          {text && (
            <button
              type="button"
              aria-label={SEARCH.clear}
              onClick={() => {
                clear()
                inputRef.current?.focus()
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </form>

        {/* 묶음이 하나면 묶음 옆에 개수가 있으므로 화면에는 보이지 않고 읽기만 한다 */}
        <p role="status" className={groups.length > 1 ? s.total : 'visually-hidden'}>
          {q && found.data && !found.isError && total > 0 && fill(SEARCH.found, { n: total })}
        </p>

        {!q ? (
          <>
            {tries}
            <Group title={SEARCH.quick}>
              {QUICK.map((d) => (
                <Row key={d.id} doc={d} today={today} words={[]} />
              ))}
            </Group>
          </>
        ) : found.isError ? (
          <Failed
            title={SEARCH.failed.title}
            body={SEARCH.failed.body}
            action={
              <button type="button" className="btn-secondary" onClick={() => void found.refetch()}>
                {SEARCH.failed.retry}
              </button>
            }
          />
        ) : found.data && total === 0 ? (
          <>
            <div className={s.none} role="status">
              <p>{fill(SEARCH.none.title, { q })}</p>
              <p>{SEARCH.none.body}</p>
            </div>
            {tries}
          </>
        ) : (
          // 검색어가 바뀌면 펼쳐 둔 묶음을 접는다
          <Results key={q} groups={groups} words={words} today={today} />
        )}
        {q && total > 0 && <p className={s.keys}>{SEARCH.keys}</p>}
      </div>
    </div>
  )
}

function Results({ groups, words, today }: { groups: readonly { kind: HitKind; hits: readonly SearchHit[] }[]; words: readonly string[]; today: string }) {
  const [open, setOpen] = useState<readonly HitKind[]>([])
  return groups.map(({ kind, hits }) => {
    const shown = open.includes(kind) ? hits : hits.slice(0, firstCount(hits.length))
    return (
      <Group key={kind} title={SEARCH_KINDS[kind]} count={fill(SEARCH.count, { n: hits.length })}>
        {shown.map(({ doc }) => (
          <Row key={doc.id} doc={doc} today={today} words={words} />
        ))}
        {shown.length < hits.length && (
          <li className={s.more}>
            <button type="button" onClick={() => setOpen([...open, kind])}>
              {fill(SEARCH.more, { kind: SEARCH_KINDS[kind], n: hits.length })}
            </button>
          </li>
        )}
      </Group>
    )
  })
}

function Group({ title, count, children }: { title: string; count?: string; children: ReactNode }) {
  return (
    <section className={s.group} aria-label={title}>
      <h2>
        {title} {count && <span>{count}</span>}
      </h2>
      <ul>{children}</ul>
    </section>
  )
}

/** 결과 한 줄: (표지) 이름 · 설명 · 기수와 날짜. 줄 전체가 링크. 사이트 밖(행사 페이지)이면 새 창 */
function Row({ doc, words, today }: { doc: ArchiveDoc; words: readonly string[]; today: string }) {
  const to = PAGE_TO.get(doc.id) ?? targetOf(doc, today) ?? '/about'
  const outside = isOutside(to)
  const meta = [doc.meta, ...(doc.tags ?? []).filter((t) => words.some((w) => t.toLowerCase().includes(w)))].filter(Boolean).join(', ')
  const room = window.innerWidth < 768 ? 48 : 100
  const body = (
    <>
      {doc.image && <img src={assetUrl(doc.image)} alt="" width={96} height={60} loading="lazy" decoding="async" />}
      <span className={s.text}>
        <b>
          <Highlight text={doc.title} words={words} />
        </b>
        {doc.summary && (
          <span>
            <Highlight text={excerpt(doc.summary, words, room)} words={words} />
          </span>
        )}
        {meta && (
          <small>
            <Highlight text={meta} words={words} />
          </small>
        )}
      </span>
      {outside && (
        <svg viewBox="0 0 24 24" role="img" aria-label="새 창">
          <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
        </svg>
      )}
    </>
  )
  return (
    <li data-kind={kindOf(doc.id)}>
      {outside ? (
        <a data-hit="" className={s.row} href={to} target="_blank" rel="noopener noreferrer">
          {body}
        </a>
      ) : (
        <Link data-hit="" className={s.row} to={to}>
          {body}
        </Link>
      )}
    </li>
  )
}
