import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { keepPrevious, useClampPage, useCompactTable, useFocusAfterRefetch } from '../boards/listHooks'
import { useListParams } from '../boards/useListParams'
import { actorLabel } from '../data/common/accounts'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import type { AdminProject, ProjectVisibility } from '../data/projects/types'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath, screenById } from '../screens'
import { AdminImage, Button, ButtonLink, DataTable, FilterTabs, PageHeader, Pagination, SearchBox, Toolbar, TotalCount, deleteConfirm, formatDate, useConfirm, useToast, type Column } from '../ui'
import s from './projects.module.css'

/** 등록일: 옮겨 온 기록에 날짜가 없으면 '-' */
const createdText = (p: AdminProject) => (p.createdAtUnknown ? '-' : formatDate(p.createdAt))

/** 수정 화면에서 목록으로 돌아올 때 쓰는 기억 (검색어 · 공개 여부 · 쪽) */
export interface ProjectListReturn {
  listSearch: string
}

type VisibilityFilter = 'all' | 'public' | 'private'
const VISIBILITY: Record<VisibilityFilter, ProjectVisibility> = { all: 'ALL', public: 'PUBLIC', private: 'PRIVATE' }
const isVisibilityFilter = (v: string): v is VisibilityFilter => v in VISIBILITY

/**
 * P-APJ-01 프로젝트 관리 (F-PRJ-003, API-PRJ-003 · 008 · 009).
 * - 공개 · 비공개 모두, 최신 등록순 20개씩, 전체 개수. 공개 여부로 거르기 (전체 · 공개 · 비공개)
 * - 검색: 제목 + 간단한 설명 ('검색 결과가 없습니다.'), 검색하면 1쪽
 * - 줄의 [공개] 스위치: 바로 공개 · 비공개 (Projects 페이지에 바로 반영)
 * - 줄 [수정] → 등록 · 수정 화면(?id=), 줄 [삭제] → 확인 → 삭제 상태(누가 · 언제). 여러 개 한꺼번에 지우기는 없음 (API-PRJ-009 한 개씩)
 * - 잠시 숨길 때는 삭제 대신 비공개 권장 (확인 문구에 안내)
 */
export function ProjectListPage() {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const location = useLocation()
  const lp = useListParams()
  const screen = screenById('P-APJ-01')
  const keyword = lp.get('q')
  const rawVisibility = lp.get('visibility')
  const visibility: VisibilityFilter = isVisibilityFilter(rawVisibility) ? rawVisibility : 'all'
  const page = lp.num('page')
  const query = { keyword: keyword || undefined, visibility: VISIBILITY[visibility], page }

  const list = useQuery({ queryKey: adminKeys.section('projects', 'list', query), queryFn: () => repos.projects.list(query), placeholderData: keepPrevious })
  const items = list.data?.items
  const { ref: listHeadRef, request: focusListHead } = useFocusAfterRefetch(list.isFetching)
  useClampPage('page', page, list.isPlaceholderData ? undefined : list.data?.page, lp.set)
  /** 처리 중인 줄 (같은 줄을 두 번 누르지 않게) */
  const [busy, setBusy] = useState<string | null>(null)
  const back: ProjectListReturn = { listSearch: location.search }
  const compact = useCompactTable()

  const cohortText = (p: AdminProject) =>
    p.cohort ? (
      `${p.cohort}기`
    ) : (
      <span className={s.none}>
        –<span className="visually-hidden">기록 없음</span>
      </span>
    )

  const toggle = async (p: AdminProject) => {
    setBusy(p.id)
    try {
      const { isPublic } = await repos.projects.setVisibility(p.id, !p.isPublic)
      toast.success(isPublic ? `‘${p.title}’ 프로젝트를 공개했습니다. Projects 페이지에 보입니다.` : `‘${p.title}’ 프로젝트를 비공개로 바꿨습니다. Projects 페이지에서 숨깁니다.`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const askDelete = async (p: AdminProject) => {
    const body = `‘${p.title}’ 프로젝트가 Projects 페이지에서 사라집니다. 잠시 숨기려면 삭제 대신 공개를 꺼 주세요.`
    if (!(await confirm(deleteConfirm('프로젝트', 1, body)))) return
    setBusy(p.id)
    try {
      await repos.projects.remove(p.id)
      toast.success(`‘${p.title}’ 프로젝트를 삭제했습니다.`)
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

  const columns: Column<AdminProject>[] = [
    { key: 'no', header: '번호', cell: (p) => <span className="num">{p.no}</span>, width: compact ? '56px' : '72px', align: 'end' },
    {
      key: 'thumb',
      header: '썸네일',
      width: compact ? '104px' : '128px',
      cell: (p) => (
        <span className={`${s.thumb} ${compact ? s.thumbSmall : ''}`}>
          {p.thumbnail ? (
            <AdminImage src={p.thumbnail.imageUrl} alt="" />
          ) : (
            <span className={s.noThumb}>
              없음<span className="visually-hidden"> (썸네일 없음)</span>
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'title',
      header: '제목',
      rowHeader: true,
      cell: (p) => (
        <span className={s.titleCell}>
          <span className={s.title}>{p.title}</span>
          {p.summary ? <span className={s.summary}>{p.summary}</span> : <span className={`${s.summary} ${s.none}`}>설명 없음</span>}
        </span>
      ),
    },
    ...(compact
      ? [
          // 좁을 때: 기수 아래 등록일
          {
            key: 'cohort',
            header: '기수 · 등록일',
            width: '112px',
            cell: (p: AdminProject) => (
              <span className={s.stack}>
                <span>{cohortText(p)}</span>
                <span className={s.when}>{createdText(p)}</span>
              </span>
            ),
          },
        ]
      : [
          { key: 'cohort', header: '기수', width: '72px', nowrap: true, cell: cohortText },
          { key: 'createdAt', header: '등록일', width: '112px', cell: (p: AdminProject) => <span className={s.when}>{createdText(p)}</span> },
          {
            key: 'updated',
            header: '마지막 수정',
            width: '136px',
            cell: (p: AdminProject) =>
              p.updated ? (
                <span className={s.stack}>
                  <span className={s.when}>{formatDate(p.updated.at)}</span>
                  <span className={s.by}>{actorLabel(p.updated.by)}</span>
                </span>
              ) : (
                <span className={s.none}>
                  –<span className="visually-hidden">수정 기록 없음</span>
                </span>
              ),
          },
        ]),
    {
      key: 'public',
      header: '공개',
      width: compact ? '96px' : '112px',
      cell: (p) => (
        <button type="button" role="switch" aria-checked={p.isPublic} aria-label={`${p.title} 공개`} className={s.switch} disabled={busy === p.id} onClick={() => void toggle(p)}>
          <span className={s.track} aria-hidden="true" />
          <span className={s.switchText}>{p.isPublic ? '공개' : '비공개'}</span>
        </button>
      ),
    },
    {
      key: 'actions',
      header: '관리',
      hideHeader: true,
      width: compact ? '84px' : '148px',
      align: 'end',
      cell: (p) => (
        <span className={`${s.rowActions} ${compact ? s.rowActionsStack : ''}`}>
          <ButtonLink variant="secondary" size="xs" to={adminPath.projectWrite(p.id)} state={back} aria-label={`${p.title} 수정`}>
            수정
          </ButtonLink>
          <Button variant="secondary" size="xs" busy={busy === p.id} aria-label={`${p.title} 삭제`} onClick={() => void askDelete(p)}>
            삭제
          </Button>
        </span>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        title={screen.title}
        description="Projects 페이지에 소개할 프로젝트를 등록하고 고칩니다. 비공개 프로젝트도 여기에는 모두 보입니다."
        actions={
          <ButtonLink to={adminPath.projectWrite()} state={back}>
            프로젝트 등록
          </ButtonLink>
        }
      />
      <h2 ref={listHeadRef} tabIndex={-1} className={`visually-hidden ${s.listHead}`}>
        프로젝트 목록
      </h2>
      <div className={s.filterRow}>
        <FilterTabs<VisibilityFilter>
          label="공개 여부"
          options={[
            { value: 'all', label: '전체' },
            { value: 'public', label: '공개' },
            { value: 'private', label: '비공개' },
          ]}
          value={visibility}
          onChange={(v) => lp.set({ visibility: v === 'all' ? null : v, page: null })}
        />
      </div>
      <Toolbar
        start={<SearchBox label="프로젝트 검색" placeholder="제목 · 간단한 설명" value={keyword} onSearch={(v) => lp.set({ q: v || null, page: null })} />}
        end={list.data && <TotalCount total={list.data.total} searching={!!keyword} />}
      />
      <DataTable
        caption={`프로젝트 목록${list.data ? `, ${list.data.page}쪽` : ''}`}
        columns={columns}
        rows={items}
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
        empty={keyword ? '검색 결과가 없습니다.' : visibility === 'public' ? '공개한 프로젝트가 없습니다.' : visibility === 'private' ? '비공개 프로젝트가 없습니다.' : '등록한 프로젝트가 없습니다.'}
        rowTone={(p) => (p.isPublic ? undefined : 'muted')}
        minWidth={compact ? 640 : 960}
      />
      {list.data && (
        <Pagination
          page={list.data.page}
          totalPages={list.data.totalPages}
          label="프로젝트 목록 쪽"
          onChange={(p) => {
            lp.set({ page: p })
            focusListHead()
          }}
        />
      )}
    </>
  )
}
