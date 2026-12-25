import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { TEAMS_EMPTY, TEAMS_EXAMPLE, TEAMS_LIST, TEAMS_TOP } from '@/content/teams'
import { useAuth } from '@/features/auth/authContext'
import { loginPath } from '@/features/auth/session'
import { Chips } from '@/features/common/Chips'
import { Empty } from '@/features/common/Notice'
import { Select } from '@/features/form/fields'
import { fill } from '@/features/home/homeData'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useRecruitStatus } from '@/hooks/useRecruitStatus'
import { useToday } from '@/hooks/useToday'
import { closingSoon, listSearch, parseListParams } from './data/rules'
import { useTeamsList, useTeamsRepo, useTeamsSummary } from './data/teamsRepo'
import { SORTS, TEAMS_CATEGORIES, TEAM_PARTS, type ListQuery, type TeamPartId, type TeamsCategory } from './data/types'
import { Fit, Icon, LoadState, Pagination, PostRows, SampleLine } from './parts'
import { SearchBox } from './SearchBox'
import s from './teams.module.css'

const ALL = 'all'
const CATEGORY_CHIPS = [{ value: ALL, label: TEAMS_LIST.all }, ...TEAMS_CATEGORIES.map((c) => ({ value: c, label: c }))]

/**
 * 팀원 찾기 목록 (/teams, P-TEM-001, 2026-12-23 새 디자인).
 * 제목과 글쓰기 버튼 → 분류 칩 · 검색 → 글 수 · 모집 중만 · 파트 · 정렬 → 마감 임박 · 최신 글 → 쪽 번호.
 * - 거르기 · 검색 · 정렬 · 쪽은 주소(?cat=&status=&part=&sort=&q=&page=)에 둔다: 뒤로 가기로 돌아오면 그대로다
 * - '마감 임박'(3일 안)은 아무것도 고르지 않은 첫 쪽에서만 위에 따로 보인다
 */
export function TeamsListPage() {
  usePageTitle(TEAMS_TOP.title)
  const [params, setParams] = useSearchParams()
  const { can } = useTeamsRepo()
  // 저장소가 못 하는 거르기 · 정렬은 주소에 있어도 쓰지 않는다
  const query = useMemo(() => {
    const { part, sort, ...q } = parseListParams(params)
    return { ...q, ...(can.terms && part ? { part } : {}), ...(can.sorts && sort ? { sort } : {}) }
  }, [params, can])
  const list = useTeamsList(query)
  const summary = useTeamsSummary().data
  const today = useToday()
  const [now] = useState(() => Date.now())
  const { search: from } = useLocation()
  const guest = useAuth().status === 'guest'
  const next = useRecruitStatus(today).generation
  const boardRef = useRef<HTMLElement>(null)
  const [fold, setFold] = useState(false)

  const narrowed = Boolean(query.category || query.status || query.part || query.q)
  /** 위에 '마감 임박'을 따로 보이는지: 아무것도 고르지 않은 첫 쪽 (마감일 순으로 받을 수 있을 때만) */
  const plain = can.sorts && !narrowed && !query.sort && query.page === 1
  const urgent = useTeamsList({ status: '모집중', sort: 'deadline', page: 1 }, plain)
  const data = list.data
  // 첫 쪽은 '마감 임박'까지 받은 뒤에 그린다: 글이 뒤늦게 끼어들어 목록이 밀리지 않게
  const ready = data && !(plain && urgent.isPending)
  const soon = plain && data && urgent.data ? urgent.data.items.filter((p) => closingSoon(p.endDate, p.status, today)) : []
  const rest = data ? data.items.filter((p) => !soon.some((x) => x.id === p.id)) : []
  const words = useMemo(() => (query.q ?? '').toLowerCase().split(/\s+/).filter(Boolean), [query.q])

  /** 거르기를 바꾸면 1쪽으로. 검색어는 치는 동안 방문 기록에 쌓지 않는다 */
  const update = (patch: Partial<ListQuery>, replace = false) => setParams(new URLSearchParams(listSearch({ ...query, page: 1, ...patch })), { replace, preventScrollReset: true })
  const reset = () => setParams(new URLSearchParams(listSearch({ q: query.q, sort: query.sort, page: 1 })), { preventScrollReset: true })

  /** 없는 쪽(?page=99)이면 주소를 실제로 보여 주는 쪽으로 바로잡는다 */
  useEffect(() => {
    if (data && !list.isPlaceholderData && data.page !== query.page) setParams(new URLSearchParams(listSearch({ ...query, page: data.page })), { replace: true, preventScrollReset: true })
  }, [data, list.isPlaceholderData, query, setParams])

  const onlySearch = Boolean(query.q) && !query.category && !query.status && !query.part
  const used = (query.part ? 1 : 0) + (query.sort ? 1 : 0)
  const rows = { from, today, now, words, sort: query.sort }

  return (
    <div className="container">
      <div className={s.board}>
        <header className={s.top}>
          <div className={s.topTitle}>
            <h1 className="page-title">{TEAMS_TOP.title}</h1>
            {/* 로그인 전에도 글쓰기로 보낸다: 로그인하면 글쓰기 화면으로 돌아온다 (F-BRD-003 규칙 6) */}
            <Link className={`btn-primary ${s.write}`} to={guest ? loginPath('/teams/write') : '/teams/write'}>
              {guest ? TEAMS_TOP.loginWrite : TEAMS_TOP.write}
            </Link>
          </div>
          <p className={`page-lead ${s.wide}`}>{TEAMS_TOP.lead}</p>
          {guest && (
            <p className={s.join}>
              <Fit text={TEAMS_TOP.notMember} short={TEAMS_TOP.notMemberShort} /> <Link to="/recruits">{fill(TEAMS_TOP.join, { next })}</Link>
            </p>
          )}
          <SampleLine text={TEAMS_EXAMPLE.list} short={TEAMS_EXAMPLE.listShort} />
        </header>

        <section ref={boardRef} className={s.list} aria-label={TEAMS_TOP.title}>
          <div className={`${s.bar} ${s.first}`}>
            <Chips label={TEAMS_LIST.categories} scroll options={CATEGORY_CHIPS} value={query.category ?? ALL} onChange={(c) => update({ category: c === ALL ? undefined : (c as TeamsCategory) })} />
            <div className={s.find}>
              <SearchBox value={query.q ?? ''} onChange={(q) => update({ q: q || undefined }, true)} />
              {(can.terms || can.sorts) && (
                <button type="button" className={s.fold} aria-expanded={fold} aria-controls="teams-filters" onClick={() => setFold(!fold)}>
                  <Icon name="filter" />
                  {TEAMS_LIST.filter}
                  {used > 0 && ` ${used}`}
                </button>
              )}
            </div>
          </div>

          <div className={s.bar}>
            <div className={s.count}>
              <p role="status">
                {data &&
                  (query.q ? (
                    fill(TEAMS_LIST.found, { n: data.total })
                  ) : narrowed ? (
                    fill(TEAMS_LIST.filtered, { n: data.total })
                  ) : (
                    summary && (
                      <>
                        <span className={s.wide}>{fill(TEAMS_LIST.total, { total: summary.total })} </span>
                        {fill(TEAMS_LIST.open, { open: summary.open })}
                      </>
                    )
                  ))}
              </p>
              {narrowed && !onlySearch && data && data.total > 0 && (
                <button type="button" className={s.reset} onClick={reset}>
                  {TEAMS_LIST.reset}
                </button>
              )}
            </div>
            <label className={s.switch}>
              {TEAMS_LIST.openOnly}
              <input type="checkbox" role="switch" checked={query.status === '모집중'} onChange={(e) => update({ status: e.target.checked ? '모집중' : undefined })} />
              <span aria-hidden="true" />
            </label>
            {(can.terms || can.sorts) && (
              <div id="teams-filters" className={s.filters} data-open={fold || undefined}>
                {can.terms && (
                  <Select small aria-label={TEAMS_LIST.part} value={query.part ?? ''} onChange={(e) => update({ part: (e.target.value || undefined) as TeamPartId | undefined })}>
                    <option value="">{TEAMS_LIST.allParts}</option>
                    {TEAM_PARTS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.short}
                      </option>
                    ))}
                  </Select>
                )}
                {can.sorts && (
                  <Select small aria-label={TEAMS_LIST.sort} value={query.sort ?? 'latest'} onChange={(e) => update({ sort: e.target.value === 'latest' ? undefined : (e.target.value as ListQuery['sort']) })}>
                    {SORTS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
            )}
          </div>

          <div className={s.found} aria-busy={list.isFetching || undefined}>
            {!ready ? (
              <LoadState query={list} />
            ) : data.total === 0 ? (
              narrowed ? (
                <Empty
                  title={TEAMS_EMPTY.title}
                  body={onlySearch ? TEAMS_EMPTY.search : query.q ? TEAMS_EMPTY.both : TEAMS_EMPTY.filter}
                  action={
                    <button type="button" className="btn-secondary" onClick={() => (onlySearch ? update({ q: undefined }) : reset())}>
                      {onlySearch ? TEAMS_LIST.clearSearch : TEAMS_LIST.reset}
                    </button>
                  }
                />
              ) : (
                <Empty {...TEAMS_EMPTY.none} />
              )
            ) : soon.length > 0 ? (
              <>
                <h2>{TEAMS_LIST.soon}</h2>
                <PostRows posts={soon} {...rows} />
                {rest.length > 0 && (
                  <>
                    <h2>{TEAMS_LIST.latest}</h2>
                    <PostRows posts={rest} {...rows} />
                  </>
                )}
              </>
            ) : (
              <>
                <h2 className="visually-hidden">{TEAMS_LIST.latest}</h2>
                <PostRows posts={rest} {...rows} />
              </>
            )}
          </div>

          {data && (
            <Pagination
              page={data.page}
              pageCount={data.pageCount}
              onPage={(page) => {
                update({ page })
                boardRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
              }}
            />
          )}
        </section>
      </div>
    </div>
  )
}
