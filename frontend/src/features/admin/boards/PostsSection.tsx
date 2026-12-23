import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { BOARD_LABEL, type BoardId, type PostCategory, type PostListQuery, type PostRow } from '../data/boards/types'
import { errorMessage } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath } from '../screens'
import {
  BulkBar,
  Button,
  ButtonLink,
  DataTable,
  EmptyState,
  FilterTabs,
  PhoneRow,
  RowTitle,
  SearchBox,
  StatusBadge,
  TablePager,
  Toolbar,
  deleteConfirm,
  doneMessage,
  formatDate,
  formatNumber,
  formatPeriod,
  formatWhen,
  useConfirm,
  useToast,
  type Column,
} from '../ui'
import { PostPanel, RecruitState } from './PostPanel'
import { POST_NOUN, authorText, boardCategories } from './display'
import { BOARD_PAGE_SIZE, PINNED_MAX } from './pageSize'
import { keepPrevious, pageSizeOf, rowId, useClampPage, useCompactTable, useFocusAfterRefetch, useHighlight, useSelection } from './listHooks'
import { useAction } from './useAction'
import { useListParams } from './useListParams'
import s from './boards.module.css'

type CategoryFilter = 'all' | PostCategory

/** 글 목록 (팀원 찾기 · 소식): 거르기 · 검색 · 자세히 · 하나씩 또는 골라서 삭제 */
export function PostsSection({ board }: { board: BoardId }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const lp = useListParams()
  const teams = board === 'teams'
  const noun = POST_NOUN[board]

  const categories = boardCategories(board)
  const rawCategory = lp.get('category') as PostCategory
  const category: CategoryFilter = categories.includes(rawCategory) ? rawCategory : 'all'
  const q = lp.get('q')
  const page = lp.num('page')
  const pageSize = pageSizeOf(lp.num('size'), BOARD_PAGE_SIZE)
  const highlight = lp.get('post')
  const query: PostListQuery = { category: category === 'all' ? undefined : category, keyword: q || undefined, page, pageSize }

  const posts = useQuery({
    queryKey: adminKeys.section('boards', 'posts', board, query),
    queryFn: () => repos.boards.listPosts(board, query),
    placeholderData: keepPrevious,
  })
  const items = posts.data?.items
  // 공개 목록 맨 위에 고정되는 최신 공지 3개 (API-BRD-001 pinned 와 같은 규칙)
  const pinned = useQuery({
    queryKey: adminKeys.section('boards', 'pinned', board),
    queryFn: async () => (await repos.boards.listPosts(board, { category: '공지', page: 1, pageSize: PINNED_MAX })).items.map((p) => p.id),
    enabled: !teams,
  })
  const isPinned = (p: PostRow) => !!pinned.data?.includes(p.id)
  const selection = useSelection<PostRow>(`${board}|${category}|${q}`, rowId)
  const { ref: headRef, request: focusHead } = useFocusAfterRefetch(posts.isFetching)
  useClampPage('page', page, posts.isPlaceholderData ? undefined : posts.data?.page, lp.set)

  const remove = useAction((ids: string[]) => repos.boards.deletePosts(ids))
  const selectAll = useAction(() => repos.boards.listPosts(board, { ...query, page: 1, pageSize: posts.data?.total }))
  const compact = useCompactTable(teams ? 1200 : 1120)
  const [open, setOpen] = useState<PostRow | null>(null)

  // 대시보드 · 작성 · 수정 화면에서 열린 글(?post=): 처음 한 번 그 줄로 스크롤하고 제목에 초점
  const rowRef = useHighlight(highlight, items)

  /** 거르기 · 검색 · 쪽을 바꾸면 강조(?post=)는 지운다 */
  const change = (patch: Record<string, string | number | null>) => lp.set({ ...patch, post: null })

  const askDelete = async (rows: PostRow[]): Promise<boolean> => {
    const comments = rows.reduce((n, r) => n + r.commentCount, 0)
    const body = `${comments ? `댓글 ${formatNumber(comments)}개도 함께 삭제됩니다.` : '홈페이지에서 바로 사라집니다.'} 삭제하면 되돌릴 수 없습니다.`
    // 닫으면 확인 팝업이 연 버튼으로 초점을 돌려준다
    if (!(await confirm(deleteConfirm(noun, rows.length, body, rows.map((r) => r.title))))) return false
    try {
      const { deletedCount } = await remove.run(rows.map((r) => r.id))
      if (deletedCount === 0) toast.info(`이미 삭제된 ${noun}입니다.`)
      else toast.success(doneMessage(noun, deletedCount, '삭제'))
      selection.clear()
      focusHead()
      return true
    } catch (e) {
      toast.error(errorMessage(e))
      return false
    }
  }

  const pickAll = async () => {
    try {
      selection.put((await selectAll.run()).items)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const title = (p: PostRow) => (
    <span className={s.titleCell}>
      {isPinned(p) && <StatusBadge tone="neutral">고정</StatusBadge>}
      <RowTitle
        buttonRef={rowRef(p.id)}
        onOpen={() => setOpen(p)}
        sub={compact && `${p.category}, ${teams ? authorText(p) : `${formatDate(p.createdAt)} 게시`}`}
      >
        {p.title}
        {p.id === highlight && <span className="visually-hidden"> (강조한 글)</span>}
      </RowTitle>
    </span>
  )
  const removeButton = (p: PostRow) => (
    <Button variant="secondary" size="xs" aria-label={`${p.title} 삭제`} onClick={() => void askDelete([p])}>
      삭제
    </Button>
  )

  const categoryColumn: Column<PostRow> = { key: 'category', header: '분류', width: teams ? '78px' : '88px', nowrap: true, cell: (p) => p.category }
  const columns: Column<PostRow>[] = teams
    ? [
        { key: 'title', header: '제목', rowHeader: true, cell: title },
        ...(compact
          ? []
          : [
              categoryColumn,
              {
                key: 'author',
                header: '작성자',
                width: '92px',
                nowrap: true,
                cell: (p: PostRow) => (
                  <>
                    {p.authorName}
                    {p.authorGeneration && <span className={s.muted}> {p.authorGeneration}기</span>}
                  </>
                ),
              },
            ]),
        { key: 'createdAt', header: '작성일', width: '114px', nowrap: true, cell: (p) => <span className={s.soft}>{formatWhen(p.createdAt)}</span> },
        { key: 'recruit', header: '모집', width: '156px', nowrap: true, cell: (p) => <RecruitState post={p} /> },
        { key: 'comments', header: '댓글', width: '56px', align: 'end', cell: (p) => formatNumber(p.commentCount) },
        { key: 'actions', header: '관리', hideHeader: true, width: '90px', align: 'end', cell: removeButton },
      ]
    : [
        { key: 'title', header: '제목', rowHeader: true, cell: title },
        ...(compact ? [] : [categoryColumn]),
        // 공개 사이트에는 소식 글 화면이 없어 조회수 대신 일정(세션 · 행사 기간)을 보여 준다
        { key: 'period', header: '일정', width: '148px', nowrap: true, cell: (p) => <span className={s.soft}>{p.startDate ? formatPeriod(p.startDate, p.endDate) : '-'}</span> },
        ...(compact ? [] : [{ key: 'createdAt', header: '게시일', width: '114px', nowrap: true, cell: (p: PostRow) => <span className={s.soft}>{formatDate(p.createdAt)}</span> }]),
        {
          key: 'actions',
          header: '관리',
          hideHeader: true,
          // 운영진 글은 [수정]도 (F-BRD-009 2 · F-BRD-010 2). 회원 글은 지우기만
          width: '144px',
          align: 'end',
          cell: (p) => (
            <span className={s.rowActions}>
              {p.byAdmin && (
                <ButtonLink variant="secondary" size="xs" to={adminPath.communityWrite(p.id)} aria-label={`${p.title} 수정`}>
                  수정
                </ButtonLink>
              )}
              {removeButton(p)}
            </span>
          ),
        },
      ]

  const filtered = !!q || category !== 'all'
  const pageAllPicked = !!items?.length && items.every((p) => selection.selected.has(p.id))
  const total = posts.data?.total ?? 0

  return (
    <section aria-labelledby={`${board}-posts`}>
      <h2 id={`${board}-posts`} ref={headRef} tabIndex={-1} className={`visually-hidden ${s.listHead}`}>
        {noun} 목록
      </h2>
      {selection.rows.length > 0 ? (
        <BulkBar count={selection.rows.length} onClear={selection.clear} all={pageAllPicked && selection.rows.length < total ? { total, busy: selectAll.pending, onSelect: () => void pickAll() } : undefined}>
          <Button variant="dangerLine" size="sm" busy={remove.pending} onClick={() => void askDelete(selection.rows)}>
            {noun} {formatNumber(selection.rows.length)}개 삭제하기
          </Button>
        </BulkBar>
      ) : (
        <Toolbar
          start={
            <FilterTabs<CategoryFilter>
              label="분류"
              options={[{ value: 'all', label: '전체' }, ...categories.map((c) => ({ value: c, label: c }))]}
              value={category}
              onChange={(v) => change({ category: v === 'all' ? null : v, page: null })}
            />
          }
          end={<SearchBox label={`${BOARD_LABEL[board]} ${noun} 검색`} placeholder={teams ? '제목, 내용, 작성자 검색' : '제목, 내용 검색'} value={q} onSearch={(v) => change({ q: v || null, page: null })} />}
        />
      )}
      <DataTable
        caption={`${noun} 목록${posts.data ? `, ${posts.data.page}쪽` : ''}`}
        fixed
        columns={columns}
        rows={items}
        rowKey={(p) => p.id}
        loading={posts.isFetching}
        error={
          posts.isError && (
            <>
              {errorMessage(posts.error)}
              <Button variant="secondary" size="xs" onClick={() => void posts.refetch()}>
                다시 불러오기
              </Button>
            </>
          )
        }
        empty={
          filtered ? (
            <EmptyState
              title="검색 결과가 없습니다"
              description="검색어나 분류를 바꿔 보세요."
              action={
                <Button variant="secondary" onClick={() => change({ q: null, category: null, page: null })}>
                  필터 초기화하기
                </Button>
              }
            />
          ) : (
            <EmptyState title={teams ? '아직 글이 없습니다' : '아직 게시한 소식이 없습니다'} />
          )
        }
        openKey={open?.id ?? (highlight || null)}
        onRowOpen={setOpen}
        selection={{ selected: selection.selected, onChange: (ids) => selection.change(ids, items ?? []), label: (p) => `${p.title} 선택` }}
        minWidth={700}
        phone={(p) => (
          <PhoneRow
            title={p.title}
            sub={teams ? `${p.category}, ${authorText(p)}, ${formatWhen(p.createdAt)}` : `${p.category}, ${p.startDate ? formatPeriod(p.startDate, p.endDate) : `${formatDate(p.createdAt)} 게시`}`}
            end={teams ? p.recruitStatus && <StatusBadge tone={p.recruitStatus === '모집중' ? 'success' : 'muted'}>{p.recruitStatus === '모집중' ? '모집 중' : '마감'}</StatusBadge> : isPinned(p) && <StatusBadge tone="neutral">고정</StatusBadge>}
            onOpen={() => setOpen(p)}
          />
        )}
        footer={
          posts.data && (
            <TablePager
              data={posts.data}
              label={`${noun} 목록 쪽`}
              firstSize={BOARD_PAGE_SIZE}
              onPage={(n) => {
                change({ page: n })
                focusHead()
              }}
              onPageSize={(n) => change({ size: n === BOARD_PAGE_SIZE ? null : n, page: null })}
            />
          )
        }
      />
      <PostPanel
        post={open}
        deleting={remove.pending}
        onClose={() => setOpen(null)}
        onDelete={async (p) => {
          if (await askDelete([p])) setOpen(null)
        }}
      />
    </section>
  )
}
