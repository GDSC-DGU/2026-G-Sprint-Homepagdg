import { Fragment, useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { formatNumber } from './format'
import { EmptyState } from './PageHeader'
import { IconChevron, IconSort } from './icons'
import { pageList, pageSizes } from './pagination'
import { useOverflowX } from './useOverflowX'
import s from './table.module.css'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  /** 행의 이름 칸 (th scope="row"): 제목 · 이름처럼 그 행을 대표하는 칸 하나 */
  rowHeader?: boolean
  sortable?: boolean
  /** 처음 누르면 어느 쪽으로 (날짜 · 점수는 desc) */
  sortFirst?: 'asc' | 'desc'
  align?: 'start' | 'center' | 'end'
  /** CSS 폭 ('96px' · '30%') */
  width?: string
  nowrap?: boolean
  /** 머리 글자를 눈에서만 숨김 ('관리' 열 등). 화면 읽기는 읽는다 */
  hideHeader?: boolean
}

export interface SortState {
  key: string
  dir: 'asc' | 'desc'
}

export interface TableSelection<T> {
  selected: ReadonlySet<string>
  onChange: (next: Set<string>) => void
  /** 체크 칸 이름: '게시글 [예시] 알고리즘 스터디 선택' */
  label: (row: T) => string
  /** 고를 수 없는 행 (잠긴 결과 등) */
  disabled?: (row: T) => boolean
}

export interface DataTableProps<T> {
  /** 표 이름 (caption). 화면에 보이는 제목이 따로 있으면 showCaption 없이 화면 읽기만 */
  caption: string
  showCaption?: boolean
  columns: readonly Column<T>[]
  /** undefined 면 아직 못 받음 (불러오는 중 뼈대) */
  rows: readonly T[] | undefined
  rowKey: (row: T) => string
  /** 다시 불러오는 중 (이전 행을 흐리게 두고 aria-busy) */
  loading?: boolean
  /** 불러오지 못했을 때 문장 (+ 다시 시도 버튼 등) */
  error?: ReactNode
  /** 비었을 때 (기본 '표시할 항목이 없습니다.'). 검색 중이면 '검색 결과가 없습니다.' 를 넘긴다 */
  empty?: ReactNode
  selection?: TableSelection<T>
  sort?: SortState | null
  onSortChange?: (next: SortState) => void
  /** 행 음영: shaded(관리자 게시글) · muted(비활성) */
  rowTone?: (row: T) => 'shaded' | 'muted' | undefined
  /** 이 폭보다 좁으면 표 상자 안에서 가로로 넘긴다 (기본 720) */
  minWidth?: number
  /** 테두리 없이 (Panel 안에 꽉 채울 때) */
  bare?: boolean
  /** 칸 너비를 width 로 고정하고 남는 폭은 width 없는 칸이 가진다 (걸러도 칸이 흔들리지 않고, 긴 글자는 말줄임) */
  fixed?: boolean
  /** 줄 어디를 눌러도 열기 (마우스). 키보드로는 이름 칸의 버튼(RowTitle)으로 연다 */
  onRowOpen?: (row: T) => void
  /** 열려 있는 줄 (옆 판) */
  openKey?: string | null
  /** 폰(767px 이하)에서 표 대신 보일 한 줄 (<PhoneRow>). 없으면 표를 가로로 넘긴다 */
  phone?: (row: T) => ReactNode
  /** 이어진 줄을 묶어 묶음마다 제목 줄을 단다 (면접 날짜). 같은 key 가 이어져 있어야 한다 */
  groupOf?: (row: T) => { key: string; label: ReactNode }
  /** 표 아래 줄 (<TablePager>) */
  footer?: ReactNode
}

/** 이름을 누르면 다른 화면으로 갈 때 (상세 화면) */
export type RowLink = Pick<LinkProps, 'to' | 'state'>

/** 이어진 줄을 같은 묶음끼리 */
function chunk<T>(rows: readonly T[], groupOf: DataTableProps<T>['groupOf']): { key: string; label: ReactNode; rows: T[] }[] {
  if (!groupOf) return [{ key: '', label: null, rows: [...rows] }]
  const out: { key: string; label: ReactNode; rows: T[] }[] = []
  for (const row of rows) {
    const g = groupOf(row)
    const last = out.at(-1)
    if (last?.key === g.key) last.rows.push(row)
    else out.push({ ...g, rows: [row] })
  }
  return out
}

/**
 * 관리자 표. 진짜 <table>: caption, th scope, 정렬은 머리 버튼 + aria-sort, 선택은 진짜 체크박스.
 * 페이지 나누기는 표 안 맨 아래(footer)의 <TablePager> (서버가 페이지를 나눠 준다).
 * 폰에서는 phone 이 있으면 표 대신 한 줄씩 보인다 (고르기는 넓은 화면에서만).
 *
 *   <DataTable caption="글 목록" fixed rows={data?.items} rowKey={(r) => r.id} loading={isFetching} onRowOpen={open}
 *     columns={[{ key: 'title', header: '제목', cell: (r) => <RowTitle onOpen={() => open(r)}>{r.title}</RowTitle>, rowHeader: true }, …]}
 *     selection={{ selected, onChange: setSelected, label: (r) => `${r.title} 선택` }}
 *     footer={data && <TablePager data={data} label="글 목록 쪽" onPage={setPage} />}
 *     empty={<EmptyState title="검색 결과가 없습니다" … />} />
 */
export function DataTable<T>(props: DataTableProps<T>) {
  const { caption, showCaption, columns, rows, rowKey, loading, error, empty, selection, sort, onSortChange, rowTone, minWidth = 720, bare, fixed, onRowOpen, openKey, phone, groupOf, footer } = props
  const small = useMediaQuery('(max-width: 767px)')
  const scrollRef = useRef<HTMLDivElement>(null)
  const overflow = useOverflowX(scrollRef)
  const colCount = columns.length + (selection ? 1 : 0)
  const pending = rows === undefined && !error
  const nothing = !error && rows?.length === 0

  // 비었으면 표 대신 안내만 (판 안에서는 판의 여백을 따른다)
  if (nothing) return <div className={bare ? undefined : s.nothing}>{typeof empty === 'string' || empty === undefined ? <EmptyState title={empty ?? '표시할 항목이 없습니다.'} /> : empty}</div>

  if (small && phone && pending)
    return (
      <div className={s.phoneList} aria-hidden="true">
        {[52, 40, 60, 46, 56].map((w) => (
          <div key={w} className={`${s.phoneRow} ${s.phoneWait}`}>
            <span className={s.skeleton} style={{ width: `${w}%` }} />
            <span className={s.skeleton} style={{ width: `${w - 16}%` }} />
          </div>
        ))}
      </div>
    )

  if (small && phone && rows && !error)
    return (
      <div className={s.wrap}>
        <ul className={`${s.phoneList} ${loading ? s.phoneBusy : ''}`} aria-label={caption} aria-busy={loading || undefined}>
          {chunk(rows, groupOf).map((g) => (
            <Fragment key={g.key}>
              {g.label && <li className={s.phoneGroup}>{g.label}</li>}
              {g.rows.map((row) => (
                <li key={rowKey(row)}>{phone(row)}</li>
              ))}
            </Fragment>
          ))}
        </ul>
        {footer}
      </div>
    )

  /** 줄 안의 버튼 · 링크 · 체크 칸을 누른 것과 글자를 끌어 고른 것은 뺀다 */
  const rowClick = onRowOpen && ((row: T) => (e: MouseEvent<HTMLTableRowElement>) => {
    if ((e.target as Element).closest('button, a, input, label, select')) return
    if (window.getSelection()?.toString()) return
    onRowOpen(row)
  })

  const line = (row: T) => {
    const key = rowKey(row)
    const checked = selection?.selected.has(key) ?? false
    return (
      <tr key={key} className={s.row} data-tone={rowTone?.(row)} data-selected={checked || undefined} data-open={openKey === key || undefined} data-click={rowClick ? true : undefined} onClick={rowClick?.(row)}>
        {selection && (
          <td className={s.selectCell}>
            <label className={s.selectLabel}>
              <input
                type="checkbox"
                checked={checked}
                disabled={selection.disabled?.(row)}
                aria-label={selection.label(row)}
                onChange={(e) => {
                  const next = new Set(selection.selected)
                  if (e.target.checked) next.add(key)
                  else next.delete(key)
                  selection.onChange(next)
                }}
              />
            </label>
          </td>
        )}
        {columns.map((c) => {
          const props = { 'data-align': c.align, className: c.nowrap ? s.nowrap : undefined }
          return c.rowHeader ? (
            <th key={c.key} scope="row" {...props}>
              {c.cell(row)}
            </th>
          ) : (
            <td key={c.key} {...props}>
              {c.cell(row)}
            </td>
          )
        })}
      </tr>
    )
  }

  return (
    <div className={`${s.wrap} ${bare ? '' : s.frame}`}>
      <div
        ref={scrollRef}
        className={s.scroll}
        role={overflow ? 'region' : undefined}
        aria-label={overflow ? `${caption} (가로로 넘겨 보기)` : undefined}
        tabIndex={overflow ? 0 : undefined}
      >
        <table className={`${s.table} ${fixed ? s.fixed : ''} ${loading && rows ? s.busy : ''}`} style={{ '--table-min': `${minWidth}px` } as CSSProperties} aria-busy={loading || pending || undefined}>
          <caption className={showCaption ? s.caption : 'visually-hidden'}>{caption}</caption>
          <thead>
            <tr>
              {selection && (
                <th scope="col" className={s.selectCell}>
                  {rows && rows.length > 0 ? <SelectAll rows={rows} rowKey={rowKey} selection={selection} /> : <span className="visually-hidden">선택</span>}
                </th>
              )}
              {columns.map((c) => {
                const active = sort?.key === c.key
                const ariaSort = c.sortable ? (active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined
                return (
                  <th key={c.key} scope="col" data-align={c.align} style={c.width ? { width: c.width } : undefined} aria-sort={ariaSort}>
                    {c.sortable && onSortChange ? (
                      <button
                        type="button"
                        className={s.sortButton}
                        data-active={active}
                        onClick={() => onSortChange({ key: c.key, dir: active ? (sort!.dir === 'asc' ? 'desc' : 'asc') : (c.sortFirst ?? 'asc') })}
                      >
                        {c.header}
                        <IconSort dir={active ? sort!.dir : undefined} />
                      </button>
                    ) : (
                      <span className={c.hideHeader ? 'visually-hidden' : undefined}>{c.header}</span>
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          {error || pending ? (
            <tbody>
              {error ? (
                <tr>
                  <td colSpan={colCount} className={s.message}>
                    <div className={s.errorRow} role="alert">
                      {error}
                    </div>
                  </td>
                </tr>
              ) : (
                Array.from({ length: 5 }, (_, i) => (
                  <tr key={i} aria-hidden="true">
                    {Array.from({ length: colCount }, (_, j) => (
                      <td key={j}>
                        <span className={s.skeleton} style={{ width: j === 0 && selection ? 18 : `${40 + ((i * 7 + j * 13) % 50)}%` }} />
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          ) : (
            chunk(rows!, groupOf).map((g) => (
              <tbody key={g.key}>
                {g.label && (
                  <tr>
                    <th scope="rowgroup" colSpan={colCount} className={s.group}>
                      {g.label}
                    </th>
                  </tr>
                )}
                {g.rows.map(line)}
              </tbody>
            ))
          )}
        </table>
      </div>
      {rows && !error && footer}
      {pending && (
        <p className="visually-hidden" role="status">
          {caption} 불러오는 중입니다
        </p>
      )}
    </div>
  )
}

/** 이름 칸: 누르면 그 줄을 연다. 글자처럼 보이는 버튼 한 줄, 넘치면 말줄임. sub 는 아래 줄 (이메일 · 좁은 화면에서 접은 칸). 여는 버튼이 줄에 따로 있으면 onOpen 없이 글자만. 다른 화면으로 가면 link */
export function RowTitle({ children, sub, light, link, onOpen, buttonRef }: { children: ReactNode; sub?: ReactNode; light?: boolean; link?: RowLink; onOpen?: () => void; buttonRef?: (el: HTMLButtonElement | null) => void }) {
  return (
    <span className={s.rowTitle}>
      {link ? (
        <Link {...link} className={s.rowTitleButton} data-light={light || undefined}>
          {children}
        </Link>
      ) : onOpen ? (
        <button ref={buttonRef} type="button" className={s.rowTitleButton} data-light={light || undefined} aria-haspopup="dialog" onClick={onOpen}>
          {children}
        </button>
      ) : (
        <span className={s.rowName}>{children}</span>
      )}
      {sub && <span className={s.rowSub}>{sub}</span>}
    </span>
  )
}

/**
 * 폰에서 표 한 줄 대신: 이름 · 설명 한 줄 | 상태. onOpen(여는 버튼)이나 link(다른 화면)가 있으면 줄 전체를 누를 수 있고 꺾쇠가 붙는다.
 * actions 는 그 아래 버튼 줄 ([수정] [삭제]).
 */
export function PhoneRow({ media, title, sub, end, actions, link, onOpen }: { media?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; actions?: ReactNode; link?: RowLink; onOpen?: () => void }) {
  const text = (
    <span className={s.phoneText}>
      <span className={s.phoneTitle}>{title}</span>
      {sub && <span className={s.phoneSub}>{sub}</span>}
    </span>
  )
  return (
    <div className={s.phoneRow}>
      {link ? (
        <Link {...link} className={s.phoneMain}>
          {media}
          {text}
          {end}
          <IconChevron dir="right" />
        </Link>
      ) : onOpen ? (
        <button type="button" className={s.phoneMain} aria-haspopup="dialog" onClick={onOpen}>
          {media}
          {text}
          {end}
          <IconChevron dir="right" />
        </button>
      ) : (
        <div className={s.phoneMain}>
          {media}
          {text}
          {end}
        </div>
      )}
      {actions && <div className={s.phoneActions}>{actions}</div>}
    </div>
  )
}

/**
 * 표 맨 아래 줄: '23개 중 1~10' | 1 2 3 | 10개씩 보기.
 * onPageSize 를 주면 처음 개수(firstSize)보다 많을 때 한 쪽에 볼 개수를 고를 수 있다. 지금 쪽은 aria-current="page".
 * 쪽을 바꾼 뒤 초점을 옮기는 것은 화면이 정한다 (보통 목록 제목).
 */
export function TablePager({
  data,
  unit = '개',
  label,
  onPage,
  firstSize = 10,
  onPageSize,
}: {
  data: { total: number; page: number; pageSize: number; totalPages: number }
  unit?: string
  label: string
  onPage: (page: number) => void
  firstSize?: number
  onPageSize?: (size: number) => void
}) {
  const { total, page, pageSize, totalPages } = data
  const from = (page - 1) * pageSize + 1
  return (
    <div className={s.pager}>
      <p className={s.range} role="status">
        {totalPages > 1 ? `${formatNumber(total)}${unit} 중 ${formatNumber(from)}~${formatNumber(Math.min(total, from + pageSize - 1))}` : `총 ${formatNumber(total)}${unit}`}
      </p>
      {totalPages > 1 && (
        <nav aria-label={label}>
          <ul className={s.pages}>
            {pageList(page, totalPages).map((p, i) =>
              p === null ? (
                <li key={`gap-${i}`} className={s.gap} aria-hidden="true">
                  …
                </li>
              ) : (
                <li key={p}>
                  <button type="button" className={s.page} aria-current={p === page ? 'page' : undefined} onClick={() => onPage(p)}>
                    {p}
                    <span className="visually-hidden">쪽</span>
                  </button>
                </li>
              ),
            )}
          </ul>
        </nav>
      )}
      {onPageSize && total > firstSize && (
        <select className={s.pageSize} aria-label="한 쪽에 볼 개수" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
          {pageSizes(firstSize).map((n) => (
            <option key={n} value={n}>
              {n}
              {unit}씩 보기
            </option>
          ))}
        </select>
      )}
    </div>
  )
}

/** 이 페이지 전체 선택 (일부만 고르면 '-' 표시) */
function SelectAll<T>({ rows, rowKey, selection }: { rows: readonly T[]; rowKey: (r: T) => string; selection: TableSelection<T> }) {
  const ref = useRef<HTMLInputElement>(null)
  const keys = rows.filter((r) => !selection.disabled?.(r)).map(rowKey)
  const count = keys.filter((k) => selection.selected.has(k)).length
  const all = keys.length > 0 && count === keys.length
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = count > 0 && !all
  }, [count, all])
  return (
    <label className={s.selectLabel}>
      <input
        ref={ref}
        type="checkbox"
        checked={all}
        disabled={keys.length === 0}
        aria-label="이 페이지 전체 선택"
        onChange={() => {
          const next = new Set(selection.selected)
          for (const k of keys) {
            if (all) next.delete(k)
            else next.add(k)
          }
          selection.onChange(next)
        }}
      />
    </label>
  )
}
