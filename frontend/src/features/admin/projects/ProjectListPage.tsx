import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { PROJECTS } from '@/content'
import { keepPrevious, pageSizeOf, useClampPage, useCompactTable, useFocusAfterRefetch } from '../boards/listHooks'
import { useListParams } from '../boards/useListParams'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import type { ProjectRow, ProjectVisibility } from '../data/projects/types'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_PROJECTS_LIVE } from '../sample'
import { adminPath, screenById } from '../screens'
import {
  AdminImage,
  Button,
  ButtonLink,
  DataTable,
  EmptyState,
  FilterTabs,
  PageHeader,
  PhoneRow,
  SearchBox,
  Switch,
  TablePager,
  Toolbar,
  formatDate,
  useConfirm,
  useToast,
  type Column,
} from '../ui'
import { PROJECT_PAGE_SIZE } from './projectForm'
import s from './projects.module.css'

/** 코드(content/projects.json)에 두기로 한 지난 프로젝트 수 (4기 Organizer 결정 2026-12-25) */
const IN_CODE = PROJECTS.filter((p) => p.status === 'done').length

/** 등록일: 옮겨 온 기록에 날짜가 없으면 '-' */
const createdText = (p: ProjectRow) => (p.createdAt ? formatDate(p.createdAt) : '-')
const cohortText = (p: ProjectRow) => (p.cohort ? `${p.cohort}기` : '-')

/** 수정 화면에서 목록으로 돌아올 때 쓰는 기억 (검색어 · 공개 여부 · 쪽) */
export interface ProjectListReturn {
  listSearch: string
}

type VisibilityFilter = 'all' | 'public' | 'private'
const VISIBILITY: Record<VisibilityFilter, ProjectVisibility> = { all: 'ALL', public: 'PUBLIC', private: 'PRIVATE' }
const isVisibilityFilter = (v: string): v is VisibilityFilter => v in VISIBILITY

/**
 * P-APJ-01 프로젝트 관리 (F-PRJ-003, API-PRJ-003 · 008 · 009).
 * - 공개 · 비공개 모두, 최신 등록순 20개씩. 공개 여부로 거르기(개수와 함께) · 이름과 설명 검색
 * - 줄의 [공개] 스위치: 바로 공개 · 비공개. 대표 이미지가 없으면 공개할 수 없다 (아카이브 카드가 비어 보인다)
 * - 줄 [수정] → 등록 · 수정 화면(?id=), 줄 [삭제] → 확인 → 삭제 상태(누가 · 언제). 여러 개 한꺼번에 지우기는 없음 (API-PRJ-009 한 개씩)
 * - 잠시 숨길 때는 삭제 대신 비공개 권장 (확인 문구에 안내)
 */
export function ProjectListPage() {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const location = useLocation()
  const navigate = useNavigate()
  const lp = useListParams()
  const screen = screenById('P-APJ-01')
  const keyword = lp.get('q')
  const rawVisibility = lp.get('visibility')
  const visibility: VisibilityFilter = isVisibilityFilter(rawVisibility) ? rawVisibility : 'all'
  const page = lp.num('page')
  const pageSize = pageSizeOf(lp.num('size'), PROJECT_PAGE_SIZE)
  const query = { keyword: keyword || undefined, visibility: VISIBILITY[visibility], page, pageSize }

  const list = useQuery({ queryKey: adminKeys.section('projects', 'list', query), queryFn: () => repos.projects.list(query), placeholderData: keepPrevious })
  // 거르기 칩의 개수 (검색어와 상관없이)
  const counts = useQuery({
    queryKey: adminKeys.section('projects', 'counts'),
    queryFn: async () => {
      const [all, open] = await Promise.all([repos.projects.list({ visibility: 'ALL', page: 1, pageSize: 1 }), repos.projects.list({ visibility: 'PUBLIC', page: 1, pageSize: 1 })])
      return { all: all.total, public: open.total, private: all.total - open.total }
    },
  })
  const { ref: listHeadRef, request: focusListHead } = useFocusAfterRefetch(list.isFetching)
  useClampPage('page', page, list.isPlaceholderData ? undefined : list.data?.page, lp.set)
  /** 처리 중인 줄 (같은 줄을 두 번 누르지 않게) */
  const [busy, setBusy] = useState<string | null>(null)
  const back: ProjectListReturn = { listSearch: location.search }
  const compact = useCompactTable(1120)

  const toggle = async (p: ProjectRow) => {
    if (!p.isPublic && !p.thumbnailUrl) {
      toast.info('대표 이미지를 추가해야 공개할 수 있습니다.', { label: '이미지 추가하기', onClick: () => navigate(adminPath.projectWrite(p.id), { state: back }) })
      return
    }
    setBusy(p.id)
    try {
      const { isPublic } = await repos.projects.setVisibility(p.id, !p.isPublic)
      toast.success(isPublic ? `'${p.title}' 프로젝트를 공개했습니다.` : `'${p.title}' 프로젝트를 비공개로 바꿨습니다.`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const askDelete = async (p: ProjectRow) => {
    const ok = await confirm({
      title: `'${p.title}' 프로젝트를 삭제할까요?`,
      body: `삭제하면 되돌릴 수 없습니다.${p.isPublic ? ' 잠시 숨기려면 비공개로 바꿔 주세요.' : ''}`,
      confirmLabel: '프로젝트 삭제하기',
      tone: 'danger',
    })
    if (!ok) return
    setBusy(p.id)
    try {
      await repos.projects.remove(p.id)
      toast.success('프로젝트를 삭제했습니다.')
      focusListHead()
    } catch (e) {
      if (isAdminRepoError(e) && e.code === 'NOT_FOUND') {
        toast.info('이미 삭제된 프로젝트입니다.')
        void list.refetch()
      } else toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const thumb = (p: ProjectRow) => <span className={s.thumb}>{p.thumbnailUrl ? <AdminImage src={p.thumbnailUrl} alt="" /> : <span className={s.noThumb}>사진 필요</span>}</span>
  const publicSwitch = (p: ProjectRow) => <Switch checked={p.isPublic} label={`${p.title} 공개`} onText="공개" offText="비공개" busy={busy === p.id} onChange={() => void toggle(p)} />
  const actions = (p: ProjectRow) => (
    <>
      <ButtonLink variant="secondary" size="xs" to={adminPath.projectWrite(p.id)} state={back} aria-label={`${p.title} 수정`}>
        수정
      </ButtonLink>
      <Button variant="secondary" size="xs" busy={busy === p.id} aria-label={`${p.title} 삭제`} onClick={() => void askDelete(p)}>
        삭제
      </Button>
    </>
  )

  const columns: Column<ProjectRow>[] = [
    { key: 'thumb', header: '대표 이미지', width: '120px', cell: thumb },
    {
      key: 'title',
      header: '이름',
      rowHeader: true,
      cell: (p) => (
        <span className={s.titleCell}>
          <span className={s.title}>
            {p.title}
            {compact && p.cohort && <span className={s.inlineSub}>{p.cohort}기</span>}
          </span>
          {p.summary && <span className={s.summary}>{p.summary}</span>}
        </span>
      ),
    },
    ...(compact
      ? []
      : [
          { key: 'cohort', header: '기수', width: '52px', nowrap: true, cell: cohortText },
          {
            key: 'createdAt',
            header: '등록일',
            width: '126px',
            cell: (p: ProjectRow) => (
              <>
                <span className={s.when}>{createdText(p)}</span>
                {p.updatedAt && <span className={s.edited}>{formatDate(p.updatedAt)} 수정</span>}
              </>
            ),
          },
        ]),
    { key: 'public', header: '공개', width: '126px', cell: publicSwitch },
    { key: 'actions', header: '관리', hideHeader: true, width: '130px', align: 'end', cell: (p) => <span className={s.rowActions}>{actions(p)}</span> },
  ]

  const reset = () => lp.set({ q: null, visibility: null, page: null })
  return (
    <>
      <PageHeader
        title={screen.title}
        description={ADMIN_PROJECTS_LIVE ? `${screen.summary} 지난 프로젝트 ${IN_CODE}개는 코드에 있어 여기에 표시되지 않습니다.` : screen.summary}
        actions={
          <ButtonLink to={adminPath.projectWrite()} state={back}>
            프로젝트 등록하기
          </ButtonLink>
        }
      />
      <h2 ref={listHeadRef} tabIndex={-1} className={`visually-hidden ${s.listHead}`}>
        프로젝트 목록
      </h2>
      <Toolbar
        start={
          <FilterTabs<VisibilityFilter>
            label="공개 여부"
            options={[
              { value: 'all', label: '전체', count: counts.data?.all },
              { value: 'public', label: '공개', count: counts.data?.public },
              { value: 'private', label: '비공개', count: counts.data?.private },
            ]}
            value={visibility}
            onChange={(v) => lp.set({ visibility: v === 'all' ? null : v, page: null })}
          />
        }
        end={<SearchBox label="프로젝트 검색" placeholder="이름, 설명 검색" value={keyword} onSearch={(v) => lp.set({ q: v || null, page: null })} />}
      />
      <DataTable
        caption={`프로젝트 목록${list.data ? `, ${list.data.page}쪽` : ''}`}
        fixed
        columns={columns}
        rows={list.data?.items}
        rowKey={(p) => p.id}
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
          keyword || visibility !== 'all' ? (
            <EmptyState
              title={keyword ? '검색 결과가 없습니다' : visibility === 'public' ? '공개한 프로젝트가 없습니다' : '비공개 프로젝트가 없습니다'}
              description={keyword ? '검색어나 공개 여부를 바꿔 보세요.' : undefined}
              action={
                <Button variant="secondary" onClick={reset}>
                  {keyword ? '필터 초기화하기' : '전체 프로젝트 보기'}
                </Button>
              }
            />
          ) : (
            <EmptyState title="등록한 프로젝트가 없습니다" />
          )
        }
        minWidth={700}
        phone={(p) => (
          <PhoneRow
            media={thumb(p)}
            title={p.title}
            sub={[p.cohort && cohortText(p), p.summary].filter(Boolean).join(', ')}
            actions={
              <>
                {publicSwitch(p)}
                <span className={s.phoneButtons}>{actions(p)}</span>
              </>
            }
          />
        )}
        footer={
          list.data && (
            <TablePager
              data={list.data}
              label="프로젝트 목록 쪽"
              firstSize={PROJECT_PAGE_SIZE}
              onPage={(n) => {
                lp.set({ page: n })
                focusListHead()
              }}
              onPageSize={(n) => lp.set({ size: n === PROJECT_PAGE_SIZE ? null : n, page: null })}
            />
          )
        }
      />
    </>
  )
}
