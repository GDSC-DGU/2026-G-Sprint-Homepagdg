import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useAdminActor } from '../auth/authContext'
import { adminKeys, errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import { ROLE_LABEL, type Role } from '../data/common/types'
import { canDeactivateUser, canResendInvitation, LAST_ACTIVE_ADMIN } from '../data/permissions'
import { INVITATION_HOURS, RESEND_GAP_MS, resendWaitMs, USERS_PAGE_SIZE } from '../data/users/rules'
import type { UserListQuery, UserListResult, UserRow } from '../data/users/types'
import { adminPath, screenById } from '../screens'
import { BulkBar, Button, ButtonLink, DataTable, FilterTabs, PageHeader, Pagination, SearchBox, Toolbar, TotalCount, useToast, type Column } from '../ui'
import { StatusDialog, UnlinkDialog, type ActionDone } from './ActionDialogs'
import { ActiveBadge, GoogleLinkBadge } from './badges'
import { asTarget, ROLE_GUIDE } from './display'
import { useCountdown, useFocusKeeper } from './hooks'
import { UserFormDialog, type UserFormDone, type UserFormTarget } from './UserFormDialog'
import s from './users.module.css'

const screen = screenById('P-AMB-01')

type RoleFilter = 'all' | Role

/** 팝업 하나의 상태: 무엇을 열었는지 + 열림. 닫는 동안에도 내용을 그리도록 값은 남긴다. key 는 열 때마다 새로 (안의 입력값을 처음으로) */
type Opened<T> = { value: T; open: boolean; key: number } | null
function useOpened<T>() {
  const [state, setState] = useState<Opened<T>>(null)
  const seq = useRef(0)
  return {
    state,
    open: (value: T) => setState({ value, open: true, key: ++seq.current }),
    close: () => setState((x) => (x ? { ...x, open: false } : x)),
  }
}

/** 선택한 사용자를 한꺼번에 바꿀 수 있는지 (API-AUTH-012 는 하나라도 안 되면 전체를 처리하지 않는다) */
function bulkPlan(rows: UserRow[], meId: string, activeAdmins: number): { isActive: boolean; blocked?: string } {
  if (rows.every((r) => !r.isActive)) return { isActive: true }
  if (rows.some((r) => !r.isActive)) return { isActive: false, blocked: '활성 · 비활성 사용자가 섞여 있습니다. 한쪽만 골라 주세요.' }
  const no = rows.map((r) => canDeactivateUser({ id: meId, role: 'ADMIN' }, asTarget(r), activeAdmins)).find((d) => !d.allowed)
  if (no) return { isActive: false, blocked: no.reason }
  // 운영진 여러 명을 한꺼번에 비활성화해도 활성 운영진이 0명이 되면 안 된다
  if (activeAdmins - rows.filter((r) => r.role === 'ADMIN').length < 1) return { isActive: false, blocked: LAST_ACTIVE_ADMIN }
  return { isActive: false }
}

/**
 * 사용자 관리 (P-AMB-01, F-AUTH-003 · 007 · 008, API-AUTH-006~012).
 * 목록(이름 · 이메일 · 학번 가림 · 기수 · 관리 유형 · Google 계정 · 상태), 관리 유형 탭(인원 수) · 검색(이름 · 학번 · 이메일 · Google 이메일),
 * 선택 비활성화 · 재활성화, 행마다 [수정] · [초대 메일 재발송](연결 대기, 1분 간격) · [연결 해제](연결됨), 변경 이력으로 가기.
 * 운영진끼리는 권한 차이가 없고, 막히는 것은 상태 규칙(자기 자신 비활성화 · 활성 운영진 0명)뿐이다 (막힌 버튼은 숨기지 않고 이유를 말한다).
 */
export function UsersPage() {
  const repos = useAdminRepos()
  const actor = useAdminActor()
  const toast = useToast()

  const [role, setRole] = useState<RoleFilter>('all')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const query: UserListQuery = { role: role === 'all' ? undefined : role, keyword: keyword || undefined, page, pageSize: USERS_PAGE_SIZE }
  const list = useQuery({ queryKey: adminKeys.section('users', 'list', query), queryFn: () => repos.users.list(query), placeholderData: keepPreviousData })
  const data = list.data
  const activeAdmins = data?.activeAdmins ?? 0

  const tableRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const keepFocus = useFocusKeeper(tableRef, headingRef, data)

  const form = useOpened<UserFormTarget>()
  const unlink = useOpened<UserRow>()
  const status = useOpened<{ users: UserRow[]; isActive: boolean }>()
  const [resending, setResending] = useState<string | null>(null)
  // 이 화면에서 초대 메일을 보낸 시각 (목록 API 에는 없다): 1분 간격의 남은 초를 보여 주려고
  const [sentAt, setSentAt] = useState<Record<string, string>>({})

  const changeFilter = (next: { role?: RoleFilter; keyword?: string }) => {
    if (next.role !== undefined) setRole(next.role)
    if (next.keyword !== undefined) setKeyword(next.keyword)
    setPage(1)
    setSelected(new Set())
  }
  const changePage = (p: number) => {
    setPage(p)
    setSelected(new Set())
    headingRef.current?.focus({ preventScroll: true })
    headingRef.current?.scrollIntoView({ block: 'start' })
  }

  const finish = (d: ActionDone | UserFormDone, close: () => void) => {
    close()
    keepFocus(`edit-${d.userId}`)
    if (d.tone === 'error') toast.error(d.message)
    else if (d.tone === 'info') toast.info(d.message)
    else toast.success(d.message)
  }

  // ── 초대 메일 재발송 (F-AUTH-003 5, API-AUTH-006): 확인 없이 바로, 결과는 토스트 ──
  const resend = async (row: UserRow) => {
    // 보내는 동안 버튼이 잠시 막혀 초점을 잃으므로, 목록이 다시 그려지면 같은 버튼으로 돌려준다
    keepFocus(`resend-${row.userId}`)
    setResending(row.userId)
    try {
      await repos.users.resendInvitation(row.userId)
      setSentAt((x) => ({ ...x, [row.userId]: new Date().toISOString() }))
      toast.success(`${row.name}에게 초대 메일을 다시 보냈습니다. 이전 링크는 더 이상 쓸 수 없고, 새 링크는 ${INVITATION_HOURS}시간 동안 쓸 수 있습니다.`)
    } catch (e) {
      // 실패해도 1분은 센다 (서버가 같은 규칙으로 막는다)
      if (isAdminRepoError(e) && (e.code === 'MAIL_FAILED' || e.code === 'RATE_LIMITED')) setSentAt((x) => ({ ...x, [row.userId]: new Date().toISOString() }))
      toast.error(isAdminRepoError(e) && e.code === 'MAIL_FAILED' ? `${row.name}에게 초대 메일을 보내지 못했습니다. 이메일이 잘못됐으면 [수정]에서 고친 뒤 다시 보내 주세요.` : errorMessage(e))
    } finally {
      setResending(null)
    }
  }

  // ── 선택 비활성화 · 재활성화 (API-AUTH-012) ──
  const rows = data?.items ?? []
  const selectedRows = rows.filter((r) => selected.has(r.userId))
  const plan = selectedRows.length ? bulkPlan(selectedRows, actor.id, activeAdmins) : null

  const columns: Column<UserRow>[] = [
    {
      key: 'name',
      header: '이름 · 이메일',
      rowHeader: true,
      cell: (r) => (
        <span className={s.nameCell}>
          <span className={s.name}>
            {r.name}
            {r.userId === actor.id && <span className={s.meTag}>나</span>}
          </span>
          <span className={s.email}>{r.email}</span>
        </span>
      ),
    },
    { key: 'studentId', header: '학번', cell: (r) => <span className="num">{r.maskedStudentId}</span>, nowrap: true },
    { key: 'cohort', header: '기수', cell: (r) => `${r.cohort}기`, nowrap: true },
    { key: 'role', header: '관리 유형', cell: (r) => <span className={r.role === 'ADMIN' ? s.adminType : undefined}>{ROLE_LABEL[r.role]}</span>, nowrap: true },
    { key: 'google', header: 'Google 계정', cell: (r) => <GoogleLinkBadge row={r} /> },
    { key: 'status', header: '상태', cell: (r) => <ActiveBadge isActive={r.isActive} />, nowrap: true },
    {
      key: 'actions',
      header: '관리',
      cell: (r) => (
        <span className={s.actions}>
          <Button variant="secondary" size="xs" data-focus-key={`edit-${r.userId}`} aria-label={`${r.name} 수정`} onClick={() => form.open({ mode: 'edit', user: r })}>
            수정
          </Button>
          {r.isActive &&
            (r.googleConnected ? (
              <Button variant="secondary" size="xs" aria-label={`${r.name} Google 계정 연결 해제`} onClick={() => unlink.open(r)}>
                연결 해제
              </Button>
            ) : (
              <ResendButton row={r} sentAt={sentAt[r.userId]} busy={resending === r.userId} onResend={() => void resend(r)} />
            ))}
        </span>
      ),
    },
  ]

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
            <Button onClick={() => form.open({ mode: 'add' })}>사용자 추가하기</Button>
          </>
        }
      />

      <Summary data={data} />

      <h2 ref={headingRef} tabIndex={-1} className={s.listHeading}>
        사용자 목록
      </h2>
      <Toolbar
        start={
          <>
            <FilterTabs<RoleFilter>
              label="관리 유형"
              options={[
                { value: 'all', label: '전체', count: data?.counts.all },
                { value: 'ADMIN', label: ROLE_LABEL.ADMIN, count: data?.counts.ADMIN },
                { value: 'GENERAL', label: ROLE_LABEL.GENERAL, count: data?.counts.GENERAL },
              ]}
              value={role}
              onChange={(v) => changeFilter({ role: v })}
            />
            <SearchBox label="사용자 검색" placeholder="이름 · 학번 · 이메일 · Google 이메일" value={keyword} onSearch={(v) => changeFilter({ keyword: v })} width={300} />
          </>
        }
      />
      <div className={s.countRow}>
        <TotalCount total={data?.total ?? 0} unit="명" searching={!!keyword} />
        <BulkBar count={selected.size} unit="명" onClear={() => setSelected(new Set())}>
          {plan && (
            <Button variant="secondary" size="xs" disabledReason={plan.blocked} onClick={() => status.open({ users: selectedRows, isActive: plan.isActive })}>
              {plan.isActive ? '선택 재활성화' : '선택 비활성화'}
            </Button>
          )}
        </BulkBar>
      </div>

      <div ref={tableRef} className={s.tableWrap}>
        <DataTable
          caption="사용자 목록"
          rows={data?.items}
          rowKey={(r) => r.userId}
          loading={list.isFetching}
          error={
            list.isError && !data ? (
              <span className={s.errorRow}>
                {errorMessage(list.error)}
                <Button variant="secondary" size="xs" onClick={() => void list.refetch()}>
                  다시 불러오기
                </Button>
              </span>
            ) : undefined
          }
          empty={keyword ? '검색 결과가 없습니다.' : '사용자가 없습니다.'}
          rowTone={(r) => (r.isActive ? undefined : 'muted')}
          selection={{ selected, onChange: setSelected, label: (r) => `${r.name} 선택` }}
          columns={columns}
          minWidth={1040}
        />
      </div>
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={changePage} label="사용자 목록 페이지" />}

      {form.state && <UserFormDialog key={`form-${form.state.key}`} target={form.state.value} open={form.state.open} activeAdmins={activeAdmins} onClose={form.close} onDone={(d) => finish(d, form.close)} />}
      {unlink.state && <UnlinkDialog key={`unlink-${unlink.state.key}`} user={unlink.state.value} open={unlink.state.open} onClose={unlink.close} onDone={(d) => finish(d, unlink.close)} />}
      {status.state && (
        <StatusDialog
          key={`status-${status.state.key}`}
          users={status.state.value.users}
          isActive={status.state.value.isActive}
          open={status.state.open}
          onClose={status.close}
          onDone={(n) => {
            const verb = status.state?.value.isActive ? '재활성화' : '비활성화'
            status.close()
            setSelected(new Set())
            keepFocus('none')
            toast.success(`사용자 ${n}명을 ${verb}했습니다.`)
          }}
        />
      )}
    </>
  )
}

/** 상단 안내 (F-AUTH-007 · 003): 관리 유형별 권한 + Google 연결 대기 인원 */
function Summary({ data }: { data: UserListResult | undefined }) {
  return (
    <section className={s.summary} aria-labelledby="users-summary-title">
      <h2 id="users-summary-title" className="visually-hidden">
        관리 유형과 Google 계정 연결 현황
      </h2>
      <div className={s.roles}>
        <h3 className={s.summaryTitle}>관리 유형</h3>
        <dl className={s.roleList}>
          {(['ADMIN', 'GENERAL'] as const).map((r) => (
            <div key={r} data-me={r === 'ADMIN' || undefined}>
              <dt>
                {ROLE_LABEL[r]}
                {r === 'ADMIN' && <span className={s.meTag}>내 권한</span>}
              </dt>
              <dd>{ROLE_GUIDE[r]}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={s.linkSummary} aria-busy={!data || undefined}>
        <h3 className={s.summaryTitle}>Google 연결 대기</h3>
        <p className={s.linkCount}>
          <span className="num">{data ? data.pendingLinks : '–'}</span>명
        </p>
        <p className={s.linkBreakdown}>{data ? <>활성 운영진 <span className="num">{data.activeAdmins}</span>명</> : ' '}</p>
        <p className={s.note}>Google 계정을 연결하기 전에는 로그인할 수 없습니다. 초대 링크는 {INVITATION_HOURS}시간 동안 한 번만 쓸 수 있고, 만료됐거나 메일이 실패했으면 [초대 메일 재발송]으로 다시 보냅니다.</p>
      </div>
    </section>
  )
}

/** [초대 메일 재발송]: 같은 사용자 1분 간격 (F-AUTH-003 5). 남은 초를 글자로 보여 준다 */
function ResendButton({ row, sentAt, busy, onResend }: { row: UserRow; sentAt: string | undefined; busy: boolean; onResend: () => void }) {
  const until = sentAt ? Date.parse(sentAt) + RESEND_GAP_MS : null
  const now = useCountdown(until)
  const wait = resendWaitMs(sentAt, now)
  const d = canResendInvitation(asTarget(row))
  const blocked = !d.allowed ? d.reason : wait > 0 ? `같은 사용자에게는 1분 뒤에 다시 보낼 수 있습니다. ${Math.ceil(wait / 1000)}초 뒤에 다시 시도해 주세요.` : undefined
  const label = wait > 0 ? `${Math.ceil(wait / 1000)}초 뒤 재발송` : '초대 메일 재발송'
  return (
    <Button variant="secondary" size="xs" busy={busy} data-focus-key={`resend-${row.userId}`} aria-label={`${row.name} ${label}`} disabledReason={blocked} onClick={onResend} className={s.resend}>
      {label}
    </Button>
  )
}
