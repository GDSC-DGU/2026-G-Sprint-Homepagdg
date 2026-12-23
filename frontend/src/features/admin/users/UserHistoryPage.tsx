import { useQuery } from '@tanstack/react-query'
import { useRef } from 'react'
import { keepPrevious, useClampPage } from '../boards/listHooks'
import { useListParams } from '../boards/useListParams'
import { useNow } from '../dashboard/useNow'
import { errorMessage } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { LOG_TYPE_LABEL, LOG_TYPES, isMailFailure, logActorLabel, logTargetLabel } from '../data/users/history'
import { kstYmd, recentRange } from '../data/users/rules'
import type { UserHistoryEntry, UserHistoryQuery, UserLogType } from '../data/users/types'
import { screenById } from '../screens'
import { Button, DataTable, DateRange, EmptyState, InlineSelect, PageHeader, PhoneRow, RowTitle, SearchBox, StatusBadge, TablePager, Toolbar, formatWhen, type Column } from '../ui'
import s from './users.module.css'

const screen = screenById('P-AMB-03')

type TypeFilter = 'all' | UserLogType
type Period = '7' | '30' | '90' | '365' | 'own'

const TYPES: { value: TypeFilter; label: string }[] = [{ value: 'all', label: '전체' }, ...LOG_TYPES.map((t) => ({ value: t, label: LOG_TYPE_LABEL[t] }))]
const PERIODS: { value: Period; label: string }[] = [
  { value: '7', label: '최근 7일' },
  { value: '30', label: '최근 30일' },
  { value: '90', label: '최근 90일' },
  { value: '365', label: '최근 1년' },
  { value: 'own', label: '직접 입력' },
]
/** 처음 기간 (F-AUTH-009 3) */
const FIRST_PERIOD: Period = '30'

/** 한 일 한 문장. 보내지 못한 메일은 배지를 앞에 붙인다 */
const content = (h: UserHistoryEntry) =>
  isMailFailure(h) ? (
    <span className={s.failed}>
      <StatusBadge tone="danger">실패</StatusBadge>
      {h.content}
    </span>
  ) : (
    h.content
  )

const columns: Column<UserHistoryEntry>[] = [
  { key: 'at', header: '일시', width: '118px', nowrap: true, cell: (h) => <span className={s.soft}>{formatWhen(h.createdAt)}</span> },
  { key: 'actor', header: '처리자', width: '92px', nowrap: true, cell: (h) => logActorLabel(h.actor) },
  { key: 'target', header: '대상', width: '104px', rowHeader: true, cell: (h) => <RowTitle>{logTargetLabel(h.target)}</RowTitle> },
  { key: 'type', header: '종류', width: '150px', nowrap: true, cell: (h) => LOG_TYPE_LABEL[h.type] },
  { key: 'content', header: '내용', cell: (h) => <span className={s.soft}>{content(h)}</span> },
]

/**
 * 변경 이력 (P-AMB-03, F-AUTH-009, API-AUTH-013): 누가 · 언제 · 누구에게 · 무엇을, 최신순 20건씩.
 * 종류 · 기간(처음은 최근 30일) · 검색(처리자 · 대상 이름 · 내용)은 주소에 둔다. 이력은 고치거나 지울 수 없어 버튼이 없다.
 */
export function UserHistoryPage() {
  const repos = useAdminRepos()
  const now = useNow()
  const lp = useListParams()
  const headRef = useRef<HTMLHeadingElement>(null)

  const type: TypeFilter = LOG_TYPES.find((t) => t === lp.get('type')) ?? 'all'
  const period: Period = PERIODS.find((p) => p.value === lp.get('days'))?.value ?? FIRST_PERIOD
  const own = period === 'own'
  const range = own ? { startDate: lp.get('from'), endDate: lp.get('to') } : recentRange(now, Number(period))
  const rangeError = !own ? null : !range.startDate || !range.endDate ? '시작일과 종료일을 모두 선택해 주세요.' : range.startDate > range.endDate ? '종료일은 시작일이나 그 뒤로 선택해 주세요.' : null
  const q = lp.get('q')
  const page = lp.num('page')
  const query: UserHistoryQuery = { type: type === 'all' ? undefined : type, ...range, keyword: q || undefined, page }
  const history = useQuery({ queryKey: adminKeys.section('users', 'history', query), queryFn: () => repos.users.history(query), placeholderData: keepPrevious, enabled: !rangeError })
  const data = rangeError ? undefined : history.data
  useClampPage('page', page, history.isPlaceholderData ? undefined : data?.page, lp.set)

  const pickPeriod = (p: Period) => {
    // 직접 입력은 보고 있던 기간에서 시작한다
    const from = p === 'own' ? range.startDate : null
    const to = p === 'own' ? range.endDate : null
    lp.set({ days: p === FIRST_PERIOD ? null : p, from, to, page: null })
  }

  return (
    <>
      <PageHeader title={screen.title} description={screen.summary} />
      <h2 ref={headRef} tabIndex={-1} className={`visually-hidden ${s.listHead}`}>
        변경 이력 목록
      </h2>
      <Toolbar
        start={
          <div className={s.filters}>
            <InlineSelect<TypeFilter> label="종류" width={216} options={TYPES} value={type} onChange={(t) => lp.set({ type: t === 'all' ? null : t, page: null })} />
            <InlineSelect<Period> label="기간" width={172} options={PERIODS} value={period} onChange={pickPeriod} />
            {own && <DateRange from={range.startDate} to={range.endDate} max={kstYmd(now)} invalid={!!rangeError} onChange={({ from, to }) => lp.set({ from, to, page: null })} />}
          </div>
        }
        end={<SearchBox label="변경 이력 검색" placeholder="이름, 내용 검색" value={q} onSearch={(v) => lp.set({ q: v || null, page: null })} />}
      />
      <DataTable
        caption={`변경 이력 목록${data ? `, ${data.page}쪽` : ''}`}
        fixed
        rows={rangeError ? [] : data?.items}
        rowKey={(h) => h.logId}
        loading={history.isFetching}
        error={
          history.isError &&
          !rangeError && (
            <>
              {errorMessage(history.error)}
              <Button variant="secondary" size="xs" onClick={() => void history.refetch()}>
                다시 불러오기
              </Button>
            </>
          )
        }
        empty={
          <EmptyState
            title={rangeError ? '기간을 확인해 주세요' : '검색 결과가 없습니다'}
            description={rangeError ?? '기간을 늘리거나 다른 종류를 선택해 보세요.'}
            action={
              <Button variant="secondary" onClick={() => lp.set({ type: null, days: null, from: null, to: null, q: null, page: null })}>
                필터 초기화하기
              </Button>
            }
          />
        }
        columns={columns}
        minWidth={700}
        phone={(h) => (
          <PhoneRow
            title={`${logTargetLabel(h.target)}, ${LOG_TYPE_LABEL[h.type]}`}
            sub={
              <>
                <span className={s.phoneContent}>{content(h)}</span>
                <span className={s.phoneWhen}>
                  {formatWhen(h.createdAt)}, {logActorLabel(h.actor)}
                </span>
              </>
            }
          />
        )}
        footer={
          data && (
            <TablePager
              data={data}
              unit="건"
              label="변경 이력 목록 쪽"
              onPage={(n) => {
                lp.set({ page: n })
                headRef.current?.focus()
              }}
            />
          )
        }
      />
    </>
  )
}
