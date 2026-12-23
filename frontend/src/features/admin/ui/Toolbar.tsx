import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { Button } from './Button'
import { formatNumber } from './format'
import { IconSearch } from './icons'
import s from './layout.module.css'

/**
 * 목록 위 한 줄: 왼쪽 거르기 | 오른쪽 검색 · 정렬. 줄을 고르면 이 자리에 BulkBar 가 대신 나온다.
 *   <Toolbar start={<FilterTabs …/>} end={<SearchBox …/>} />
 */
export function Toolbar({ start, end, label }: { start?: ReactNode; end?: ReactNode; label?: string }) {
  return (
    <div className={s.toolbar} role={label ? 'group' : undefined} aria-label={label}>
      {start && <div className={s.toolbarStart}>{start}</div>}
      {end && <div className={s.toolbarEnd}>{end}</div>}
    </div>
  )
}

/** '전체 24개' (F-ABD-001 1: 전체 게시글 수 표시). 검색 중이면 '검색 결과 3개' */
export function TotalCount({ total, unit = '개', searching }: { total: number; unit?: string; searching?: boolean }) {
  return (
    <p className={s.total} aria-live="polite">
      {searching ? '검색 결과' : '전체'}{' '}
      <strong className="num">{formatNumber(total)}</strong>
      {unit}
    </p>
  )
}

/** 입력을 멈춘 뒤 찾기까지 (글자마다 요청하지 않게) */
const SEARCH_DELAY_MS = 300

/**
 * 검색 칸. 입력을 멈추면 바로 거르고(300ms), Enter 를 누르면 기다리지 않는다. 비우면 전체. role="search" 랜드마크.
 *   <SearchBox label="글 검색" placeholder="제목, 내용, 작성자 검색" value={q} onSearch={setQ} />
 */
export function SearchBox({ label, placeholder, value, onSearch, width }: { label: string; placeholder?: string; value: string; onSearch: (q: string) => void; width?: number }) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  /** 이 칸이 마지막으로 찾은 말. 바깥 값이 이것과 같으면 쓰던 글자(뒤의 빈칸 등)를 건드리지 않는다 */
  const [sent, setSent] = useState(value)
  // 바깥에서 검색어가 바뀌면(탭 이동 · 초기화) 칸도 맞춘다 (렌더 중에 맞추기: effect 로 한 번 더 그리지 않게)
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    if (value !== sent) {
      setSent(value)
      setDraft(value)
    }
  }
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const search = (text: string) => {
    window.clearTimeout(timer.current)
    const q = text.trim()
    if (q === sent) return
    setSent(q)
    onSearch(q)
  }
  // 기다리는 동안 부모가 다시 그려도 늘 지금의 search 를 부르게
  const latest = useRef(search)
  useEffect(() => {
    latest.current = search
  })
  const type = (text: string) => {
    setDraft(text)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => latest.current(text), SEARCH_DELAY_MS)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    search(draft)
  }
  return (
    <form role="search" aria-label={label} className={s.search} onSubmit={submit}>
      <div className={s.searchBox}>
        <label htmlFor={id} className="visually-hidden">
          {label}
        </label>
        <IconSearch className={s.searchIcon} />
        <input id={id} type="search" className={s.searchInput} style={width ? { width } : undefined} placeholder={placeholder} value={draft} onChange={(e) => type(e.target.value)} />
      </div>
    </form>
  )
}

export interface FilterOption<V extends string> {
  value: V
  label: string
  /** 탭마다 인원 · 개수 (F-AMB-002 1) */
  count?: number
}

/**
 * 거르기 탭 (분류 · 관리 유형 · 전형 결과): 하나만 눌린 버튼 묶음 (aria-pressed).
 * 화면 안 내용을 바꾸는 '탭'(Tabs)과 달리 같은 목록을 거른다.
 *   <FilterTabs label="분류" options={[{ value: 'all', label: '전체', count: 24 }, …]} value={cat} onChange={setCat} />
 */
export function FilterTabs<V extends string>({ label, options, value, onChange }: { label: string; options: readonly FilterOption<V>[]; value: V; onChange: (v: V) => void }) {
  return (
    <div role="group" aria-label={label} className={s.filters}>
      {options.map((o) => (
        <button key={o.value} type="button" className={s.filter} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined && <span className={s.filterCount}>{formatNumber(o.count)}</span>}
        </button>
      ))}
    </div>
  )
}

/**
 * 선택 줄: 표에서 체크하면 거르기 줄 자리에 나타나 'N개 선택됨' + 할 일(글 N개 삭제하기 …) + 선택 해제.
 * 바뀌면 화면 읽기가 개수를 읽는다. all: 이 쪽을 다 골랐을 때 '조건에 맞는 N개 모두 선택하기'.
 */
export function BulkBar({ count, unit = '개', onClear, all, children }: { count: number; unit?: string; onClear: () => void; all?: { total: number; busy?: boolean; onSelect: () => void }; children: ReactNode }) {
  if (count === 0) return null
  return (
    <div className={s.bulk} role="group" aria-label="선택한 항목에 할 일">
      <span className={s.bulkCount} aria-live="polite">
        <span className="num">{formatNumber(count)}</span>
        {unit} 선택됨
      </span>
      {children}
      {all && (
        <Button variant="ghost" size="sm" className={s.bulkAll} busy={all.busy} onClick={all.onSelect}>
          조건에 맞는 {formatNumber(all.total)}
          {unit} 모두 선택하기
        </Button>
      )}
      <Button variant="ghost" size="sm" className={s.bulkClear} onClick={onClear}>
        선택 해제
      </Button>
    </div>
  )
}

/** 이름이 칸 안에 보이는 고르기 (목록 위 거르기: '종류 전체 ⌄'). 진짜 <select> */
export function InlineSelect<V extends string>({ label, options, value, onChange, width }: { label: string; options: readonly { value: V; label: string }[]; value: V; onChange: (v: V) => void; width: number }) {
  return (
    <label className={s.inlineSelect} style={{ width, '--n': label.length } as CSSProperties}>
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as V)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

/** 직접 고르는 기간: [시작일] 부터 [종료일] 까지 */
export function DateRange({ from, to, max, invalid, onChange }: { from: string; to: string; max?: string; invalid?: boolean; onChange: (range: { from: string; to: string }) => void }) {
  return (
    <span className={s.dates}>
      <input type="date" aria-label="시작일" value={from} max={max} aria-invalid={invalid || undefined} onChange={(e) => onChange({ from: e.target.value, to })} />
      부터
      <input type="date" aria-label="종료일" value={to} max={max} aria-invalid={invalid || undefined} onChange={(e) => onChange({ from, to: e.target.value })} />
      까지
    </span>
  )
}
