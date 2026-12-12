import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useNow } from '../dashboard/useNow'
import { adminKeys, errorMessage, useAdminRepos } from '../data'
import { LOG_TYPE_LABEL, LOG_TYPES, logActorLabel, logTargetLabel } from '../data/users/history'
import { HISTORY_PAGE_SIZE, kstYmd, recentRange } from '../data/users/rules'
import type { UserHistoryEntry, UserHistoryQuery, UserLogType } from '../data/users/types'
import { adminPath } from '../screens'
import { Button, DataTable, DateTimeField, EmptyState, PageHeader, Pagination, SearchBox, SelectField, TotalCount, formatDateTime, formatPeriod, type Column } from '../ui'
import s from './users.module.css'

type TypeFilter = '' | UserLogType
type Period = '7' | '30' | '90' | '365' | 'custom'

const PERIODS: { value: Period; label: string }[] = [
  { value: '7', label: '최근 7일' },
  { value: '30', label: '최근 30일' },
  { value: '90', label: '최근 90일' },
  { value: '365', label: '최근 1년' },
  { value: 'custom', label: '직접 지정' },
]

const columns: Column<UserHistoryEntry>[] = [
  { key: 'at', header: '일시', cell: (h) => <span className="num">{formatDateTime(h.createdAt)}</span>, nowrap: true, width: '152px' },
  {
    key: 'actor',
    header: '처리자',
    cell: (h) => <span className={h.actor.type === 'ADMIN' ? undefined : s.quiet}>{logActorLabel(h.actor)}</span>,
    nowrap: true,
    width: '120px',
  },
  { key: 'target', header: '대상', rowHeader: true, cell: (h) => <span className={h.target.userId ? s.name : s.quiet}>{logTargetLabel(h.target)}</span>, width: '140px' },
  { key: 'type', header: '종류', cell: (h) => <span className={s.actionLabel}>{LOG_TYPE_LABEL[h.type]}</span>, nowrap: true, width: '150px' },
  { key: 'content', header: '내용', cell: (h) => h.content },
]

/**
 * 사용자 변경 이력 (P-AMB-03, F-AUTH-009, API-AUTH-013).
 * 누가 · 언제 · 누구에게 · 무엇을, 최신순 20건씩. 종류 · 기간(기본 최근 30일) · 검색(처리자 · 대상 이름 · 내용).
 * 이력은 고칠 수도 지울 수도 없다 (버튼 없음). 개인정보가 삭제된 회원은 '삭제된 회원'으로 보인다.
 */
export function UserHistoryPage() {
  const repos = useAdminRepos()
  const now = useNow()
  const today = kstYmd(now)
  const [type, setType] = useState<TypeFilter>('')
  const [period, setPeriod] = useState<Period>('30')
  const [custom, setCustom] = useState(() => recentRange(now))
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const range = period === 'custom' ? custom : recentRange(now, Number(period))
  const rangeError = period !== 'custom' ? null : !custom.startDate || !custom.endDate ? '시작일과 종료일을 모두 골라 주세요.' : custom.startDate > custom.endDate ? '시작일이 종료일보다 늦습니다.' : null
  const query: UserHistoryQuery = { type: type || undefined, startDate: range.startDate, endDate: range.endDate, keyword: keyword || undefined, page }
  const history = useQuery({ queryKey: adminKeys.section('users', 'history', query), queryFn: () => repos.users.history(query), placeholderData: keepPreviousData, enabled: !rangeError })
  const data = rangeError ? undefined : history.data

  const reset = (fn: () => void) => {
    fn()
    setPage(1)
  }
  const changePage = (p: number) => {
    setPage(p)
    headingRef.current?.focus({ preventScroll: true })
    headingRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <>
      <PageHeader
        back={{ to: adminPath.users, label: '사용자 관리' }}
        title="사용자 변경 이력"
        description="누가 언제 어떤 사용자에게 무엇을 했는지 최신순으로 보여 줍니다. 이력은 수정하거나 삭제할 수 없습니다."
      />

      <h2 ref={headingRef} tabIndex={-1} className={s.listHeading}>
        변경 이력 목록
      </h2>
      <div className={s.historyFilters}>
        <SelectField
          label="종류"
          options={[{ value: '', label: '전체' }, ...LOG_TYPES.map((t) => ({ value: t, label: LOG_TYPE_LABEL[t] }))]}
          value={type}
          onChange={(e) => reset(() => setType(e.target.value as TypeFilter))}
          className={s.periodField}
        />
        <SelectField label="기간" options={PERIODS} value={period} onChange={(e) => reset(() => setPeriod(e.target.value as Period))} className={s.periodField} />
        {period === 'custom' && (
          <>
            <DateTimeField label="시작일" value={custom.startDate} max={today} onChange={(e) => reset(() => setCustom((c) => ({ ...c, startDate: e.target.value })))} error={rangeError} className={s.dateField} />
            <DateTimeField label="종료일" value={custom.endDate} max={today} onChange={(e) => reset(() => setCustom((c) => ({ ...c, endDate: e.target.value })))} className={s.dateField} />
          </>
        )}
        <div className={s.searchSlot}>
          <SearchBox label="변경 이력 검색" placeholder="처리자 · 대상 이름 · 내용" value={keyword} onSearch={(v) => reset(() => setKeyword(v))} width={260} />
        </div>
      </div>
      <div className={s.countRow}>
        <TotalCount total={data?.total ?? 0} unit="건" searching={!!keyword} />
        {!rangeError && (
          <p className={s.rangeNote}>
            기간 <span className="num">{formatPeriod(range.startDate, range.endDate)}</span> · 최신순 · {HISTORY_PAGE_SIZE}건씩
          </p>
        )}
      </div>

      <DataTable
        caption="사용자 변경 이력"
        rows={rangeError ? [] : data?.items}
        rowKey={(h) => h.logId}
        loading={history.isFetching}
        error={
          history.isError && !data ? (
            <span className={s.errorRow}>
              {errorMessage(history.error)}
              <Button variant="secondary" size="xs" onClick={() => void history.refetch()}>
                다시 불러오기
              </Button>
            </span>
          ) : undefined
        }
        empty={
          rangeError ? (
            <EmptyState title="기간을 확인해 주세요." description={rangeError} />
          ) : (
            <EmptyState title="조건에 맞는 이력이 없어요." description="기간을 넓히거나 종류를 '전체'로 바꿔 보세요." />
          )
        }
        columns={columns}
        minWidth={880}
      />
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={changePage} label="변경 이력 페이지" />}
    </>
  )
}
