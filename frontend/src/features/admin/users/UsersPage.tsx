import { useQuery } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { useMyUserId } from '../auth/authContext'
import { keepPrevious, pageSizeOf, useClampPage, useCompactTable, useSelection } from '../boards/listHooks'
import { BOARD_PAGE_SIZE } from '../boards/pageSize'
import { useAction } from '../boards/useAction'
import { useListParams } from '../boards/useListParams'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { ROLE_LABEL, type Role } from '../data/common/types'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { everyUser, listUsers, type LinkFilter } from '../data/users/linkFilter'
import { ROLES } from '../data/users/rules'
import type { UserListQuery, UserRow } from '../data/users/types'
import { adminPath, screenById } from '../screens'
import { BulkBar, Button, ButtonLink, DataTable, EmptyState, Facts, FilterTabs, PageHeader, PhoneRow, RowTitle, SearchBox, StatusBadge, TablePager, Tabs, Toolbar, formatNumber, useConfirm, useToast, type Column } from '../ui'
import { IconChevron } from '../ui/icons'
import { ROLE_GUIDE, bulkPlan, cohortText, statusConfirm, statusDone } from './display'
import { useFocusKeeper, useMailState, type MailState } from './hooks'
import { UserPanel } from './UserPanel'
import s from './users.module.css'

const screen = screenById('P-AMB-01')

type RoleTab = 'all' | Role
type LinkTab = 'all' | LinkFilter

/** 열린 판: 추가 · 한 사람 수정 */
type Panel = { user: UserRow | null } | null

const userKey = (u: UserRow) => u.userId

/**
 * 사용자 (P-AMB-01, F-AUTH-003 · 007 · 008, API-AUTH-006~012).
 * - 탭은 유형(인원 수), 칩은 Google 연결 상태(서버 조건이 없어 data/users/linkFilter.ts 가 거른다), 검색은 이름 · 학번 · 이메일 · Google 이메일
 * - [추가하기] · [수정]은 오른쪽 판(UserPanel). 연결 대기면 줄에서 바로 초대 메일을 다시 보낸다 (같은 사람은 1분 간격)
 * - 골라서 한꺼번에 비활성화 · 다시 활성화. 섞어 골랐거나 내 계정이 있으면 이유를 적는다
 */
export function UsersPage() {
  const repos = useAdminRepos()
  const myId = useMyUserId()
  const toast = useToast()
  const confirm = useConfirm()
  const lp = useListParams()

  const role: RoleTab = ROLES.find((r) => r === lp.get('role')) ?? 'all'
  const link: LinkTab = (['linked', 'pending'] as const).find((l) => l === lp.get('link')) ?? 'all'
  const linkFilter = link === 'all' ? undefined : link
  const q = lp.get('q')
  const page = lp.num('page')
  const filter: UserListQuery = { role: role === 'all' ? undefined : role, keyword: q || undefined }
  const query: UserListQuery = { ...filter, page, pageSize: pageSizeOf(lp.num('size'), BOARD_PAGE_SIZE) }
  const list = useQuery({ queryKey: adminKeys.section('users', 'list', link, query), queryFn: () => listUsers(repos.users, linkFilter, query), placeholderData: keepPrevious })
  const counts = useQuery({ queryKey: adminKeys.section('users', 'counts', q), queryFn: () => repos.users.counts(q || undefined), placeholderData: keepPrevious })
  const data = list.data
  const items = data?.items
  useClampPage('page', page, list.isPlaceholderData ? undefined : data?.page, lp.set)

  const selection = useSelection<UserRow>(`${role}|${link}|${q}`, userKey)
  const { states: mail, mark } = useMailState()
  const [panel, setPanel] = useState<Panel>(null)
  const [guide, setGuide] = useState(false)
  const guideId = useId()
  const narrow = useCompactTable(1280)
  const tight = useCompactTable(1120)

  const tableRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  const keepFocus = useFocusKeeper(tableRef, headRef, items)

  // ── 초대 메일 재발송 (F-AUTH-003 5, API-AUTH-006): 되돌릴 것이 없어 묻지 않고 바로 ──
  const [sending, setSending] = useState<string | null>(null)
  const resend = async (u: UserRow) => {
    setSending(u.userId)
    try {
      await repos.users.resendInvitation(u.userId)
      mark(u.userId, 'sent')
      toast.success(`${u.name}에게 초대 메일을 다시 보냈습니다. 이전 링크는 사용할 수 없습니다.`)
    } catch (e) {
      if (isAdminRepoError(e) && e.code === 'MAIL_FAILED') {
        mark(u.userId, 'failed')
        toast.error(`${u.name}에게 메일을 보내지 못했습니다. 이메일 주소를 확인해 주세요.`)
      } else toast.error(errorMessage(e))
    } finally {
      setSending(null)
      keepFocus(u.userId)
    }
  }

  // ── 고른 사람 한꺼번에 (API-AUTH-012) ──
  const setActive = useAction((ids: string[], isActive: boolean) => repos.users.setActive(ids, isActive))
  const selectAll = useAction(() => everyUser(repos.users, linkFilter, filter))
  const plan = selection.rows.length ? bulkPlan(selection.rows, myId) : null
  const changeStatus = async (users: UserRow[], isActive: boolean) => {
    if (!(await confirm(statusConfirm(users, isActive)))) return
    try {
      await setActive.run(users.map(userKey), isActive)
      toast.success(statusDone(users, isActive))
      selection.clear()
      headRef.current?.focus()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  const pickAll = async () => {
    try {
      selection.put(await selectAll.run())
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const name = (u: UserRow) => `${u.name}${u.userId === myId ? ' (내 계정)' : ''}`
  const edit = (u: UserRow) => setPanel({ user: u })
  /** 아직 연결하지 않은 사람에게 할 일. 보낸 지 1분이 안 됐으면 '발송 완료' */
  const mailAction = (u: UserRow) => {
    if (u.googleConnected || !u.isActive || mail[u.userId] === 'failed') return null
    if (mail[u.userId] === 'sent') return <span className={s.sent}>발송 완료</span>
    return (
      <Button variant="secondary" size="xs" busy={sending === u.userId} aria-label={`${u.name}에게 초대 메일 재발송`} onClick={() => void resend(u)}>
        초대 메일 재발송
      </Button>
    )
  }
  const editLabel = (u: UserRow) => (mail[u.userId] === 'failed' && !u.googleConnected && u.isActive ? '이메일 수정하기' : '수정')

  const columns: Column<UserRow>[] = [
    {
      key: 'name',
      header: '이름과 이메일',
      rowHeader: true,
      cell: (u) => (
        <RowTitle sub={[u.email, narrow && cohortText(u)].filter(Boolean).join(', ')}>
          {name(u)}
          {tight && !u.isActive && (
            <span className={s.inlineBadge}>
              <StatusBadge tone="muted">비활성</StatusBadge>
            </span>
          )}
        </RowTitle>
      ),
    },
    ...(narrow
      ? []
      : ([
          { key: 'studentId', header: '학번', width: '118px', nowrap: true, cell: (u) => u.maskedStudentId || '-' },
          { key: 'cohort', header: '기수', width: '56px', nowrap: true, cell: (u) => cohortText(u) ?? '-' },
        ] satisfies Column<UserRow>[])),
    { key: 'role', header: '유형', width: '86px', nowrap: true, cell: (u) => ROLE_LABEL[u.role] },
    ...(tight ? [] : ([{ key: 'status', header: '상태', width: '86px', nowrap: true, cell: (u) => (u.isActive ? '활성' : <StatusBadge tone="muted">비활성</StatusBadge>) }] satisfies Column<UserRow>[])),
    { key: 'google', header: 'Google 연결', width: tight ? '116px' : '148px', nowrap: true, cell: (u) => <LinkState user={u} mail={mail[u.userId]} /> },
    {
      key: 'actions',
      header: '관리',
      hideHeader: true,
      width: '214px',
      align: 'end',
      cell: (u) => (
        <span className={s.rowActions}>
          {mailAction(u)}
          <Button variant="secondary" size="xs" data-focus-key={u.userId} aria-label={`${u.name} ${editLabel(u)}`} onClick={() => edit(u)}>
            {editLabel(u)}
          </Button>
        </span>
      ),
    },
  ]

  const filtered = !!q || link !== 'all'
  const reset = () => lp.set({ q: null, link: null, role: null, page: null })
  const total = data?.total ?? 0
  const pageAllPicked = !!items?.length && items.every((u) => selection.selected.has(u.userId))

  const table = (
    <>
      {guide && (
        <div id={guideId} className={s.guide}>
          <Facts items={ROLES.map((r) => [ROLE_LABEL[r], ROLE_GUIDE[r]] as const)} />
        </div>
      )}
      <h2 ref={headRef} tabIndex={-1} className={`visually-hidden ${s.listHead}`}>
        사용자 목록
      </h2>
      {plan ? (
        <BulkBar
          count={selection.rows.length}
          unit="명"
          onClear={selection.clear}
          all={pageAllPicked && selection.rows.length < total ? { total, busy: selectAll.pending, onSelect: () => void pickAll() } : undefined}
        >
          {plan.blocked ? (
            <span className={s.blocked} role="status">
              {plan.blocked}
            </span>
          ) : (
            <Button variant={plan.isActive ? 'secondary' : 'dangerLine'} size="sm" busy={setActive.pending} onClick={() => void changeStatus(selection.rows, plan.isActive)}>
              {formatNumber(selection.rows.length)}명 {plan.isActive ? '다시 활성화하기' : '비활성화하기'}
            </Button>
          )}
        </BulkBar>
      ) : (
        <Toolbar
          start={
            <FilterTabs<LinkTab>
              label="Google 연결 상태"
              options={[
                { value: 'all', label: '전체' },
                { value: 'linked', label: '연결됨' },
                { value: 'pending', label: '연결 대기' },
              ]}
              value={link}
              onChange={(v) => lp.set({ link: v === 'all' ? null : v, page: null })}
            />
          }
          end={<SearchBox label="사용자 검색" placeholder="이름, 학번, 이메일 검색" value={q} onSearch={(v) => lp.set({ q: v || null, page: null })} />}
        />
      )}
      <div ref={tableRef}>
        <DataTable
          caption={`사용자 목록${data ? `, ${data.page}쪽` : ''}`}
          fixed
          columns={columns}
          rows={items}
          rowKey={userKey}
          loading={list.isFetching}
          error={
            list.isError && (
              <>
                {errorMessage(list.error)}
                <Button variant="secondary" size="xs" onClick={() => void list.refetch()}>
                  다시 불러오기
                </Button>
              </>
            )
          }
          empty={
            <EmptyState
              title={q ? '검색 결과가 없습니다' : '해당하는 사용자가 없습니다'}
              description={q ? '검색어나 유형을 바꿔 보세요.' : '유형이나 연결 상태를 바꿔 보세요.'}
              action={
                (filtered || role !== 'all') && (
                  <Button variant="secondary" onClick={reset}>
                    필터 초기화하기
                  </Button>
                )
              }
            />
          }
          openKey={panel?.user?.userId ?? null}
          selection={{ selected: selection.selected, onChange: (ids) => selection.change(ids, items ?? []), label: (u) => `${u.name} 선택` }}
          minWidth={640}
          phone={(u) => (
            <div data-focus-key={u.userId}>
              <PhoneRow
                title={name(u)}
                sub={[ROLE_LABEL[u.role], cohortText(u), u.email].filter(Boolean).join(', ')}
                end={!u.isActive ? <StatusBadge tone="muted">비활성</StatusBadge> : !u.googleConnected && <LinkState user={u} mail={mail[u.userId]} />}
                actions={mailAction(u)}
                onOpen={() => edit(u)}
              />
            </div>
          )}
          footer={
            data && (
              <TablePager
                data={data}
                unit="명"
                label="사용자 목록 쪽"
                firstSize={BOARD_PAGE_SIZE}
                onPage={(n) => {
                  lp.set({ page: n })
                  headRef.current?.focus()
                }}
                onPageSize={(n) => lp.set({ size: n === BOARD_PAGE_SIZE ? null : n, page: null })}
              />
            )
          }
        />
      </div>
    </>
  )

  const tab = (value: RoleTab, label: string) => ({ value, label, count: counts.data?.[value], panel: table })
  return (
    <>
      <PageHeader
        title={screen.title}
        description={screen.summary}
        actions={
          <>
            <ButtonLink variant="secondary" to={adminPath.userHistory}>
              변경 이력 보기
            </ButtonLink>
            <Button onClick={() => setPanel({ user: null })}>사용자 추가하기</Button>
          </>
        }
      />
      <Tabs<RoleTab>
        label="사용자 유형"
        value={role}
        onChange={(v) => lp.set({ role: v === 'all' ? null : v, page: null })}
        items={[tab('all', '전체'), ...ROLES.map((r) => tab(r, ROLE_LABEL[r]))]}
        end={
          <Button variant="ghost" className={s.guideButton} aria-expanded={guide} aria-controls={guide ? guideId : undefined} onClick={() => setGuide(!guide)}>
            권한 안내
            <IconChevron dir={guide ? 'up' : 'down'} />
          </Button>
        }
      />
      {panel && (
        <UserPanel
          user={panel.user}
          mail={panel.user ? mail[panel.user.userId] : undefined}
          onMail={mark}
          onClose={() => {
            setPanel(null)
            if (panel.user) keepFocus(panel.user.userId)
          }}
          onSaved={({ message, failed }) => {
            setPanel(null)
            if (panel.user) keepFocus(panel.user.userId)
            if (failed) toast.error(message)
            else toast.success(message)
          }}
        />
      )}
    </>
  )
}

/**
 * Google 연결 상태 (F-AUTH-003). 손볼 일이 있는 것만 배지로.
 * 발송 실패는 이 화면에서 보낸 메일만 안다. 초대 링크의 만료도 목록 API 에 없어 표시하지 않는다.
 */
function LinkState({ user, mail }: { user: UserRow; mail?: MailState }) {
  if (user.googleConnected) return <>연결됨</>
  if (!user.isActive) return <>연결 전</>
  return mail === 'failed' ? <StatusBadge tone="danger">발송 실패</StatusBadge> : <StatusBadge tone="warning">연결 대기</StatusBadge>
}
