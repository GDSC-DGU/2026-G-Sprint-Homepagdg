import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { BOARD_LABEL, type BoardId, type CommentListQuery, type CommentRow, type PostRow } from '../data/boards/types'
import { errorMessage } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { BulkBar, Button, DataTable, EmptyState, PhoneRow, RowTitle, SearchBox, TablePager, Toolbar, deleteConfirm, doneMessage, formatNumber, formatWhen, useConfirm, useToast, type Column } from '../ui'
import { CommentPanel } from './CommentPanel'
import { PostPanel } from './PostPanel'
import { BOARD_PAGE_SIZE } from './pageSize'
import { POST_NOUN, authorText } from './display'
import { keepPrevious, pageSizeOf, rowId, useClampPage, useCompactTable, useFocusAfterRefetch, useHighlight, useSelection } from './listHooks'
import { useAction } from './useAction'
import { useListParams } from './useListParams'
import s from './boards.module.css'

/** 댓글 목록: 검색 · 자세히 · 원문 보기 · 하나씩 또는 골라서 삭제 */
export function CommentsSection({ board }: { board: BoardId }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const lp = useListParams()
  const page = lp.num('cpage')
  const pageSize = pageSizeOf(lp.num('csize'), BOARD_PAGE_SIZE)
  const cq = lp.get('cq')
  const highlight = lp.get('comment')
  const query: CommentListQuery = { keyword: cq || undefined, page, pageSize }

  const comments = useQuery({
    queryKey: adminKeys.section('boards', 'comments', board, query),
    queryFn: () => repos.boards.listComments(board, query),
    placeholderData: keepPrevious,
  })
  const items = comments.data?.items
  const selection = useSelection<CommentRow>(`${board}|${cq}`, rowId)
  const { ref: headRef, request: focusHead } = useFocusAfterRefetch(comments.isFetching)
  useClampPage('cpage', page, comments.isPlaceholderData ? undefined : comments.data?.page, lp.set)
  const remove = useAction((ids: string[]) => repos.boards.deleteComments(ids))
  const removePost = useAction((ids: string[]) => repos.boards.deletePosts(ids))
  const selectAll = useAction(() => repos.boards.listComments(board, { ...query, page: 1, pageSize: comments.data?.total }))
  const compact = useCompactTable(1200)
  const [open, setOpen] = useState<CommentRow | null>(null)
  /** [원문 보기]로 연 글 */
  const [post, setPost] = useState<PostRow | null>(null)

  // 대시보드에서 연 댓글(?comment=): 처음 한 번 그 줄로
  const rowRef = useHighlight(highlight, items)

  const change = (patch: Record<string, string | number | null>) => lp.set({ ...patch, comment: null })

  const askDelete = async (rows: CommentRow[]): Promise<boolean> => {
    if (!(await confirm(deleteConfirm('댓글', rows.length, '홈페이지에서 바로 사라집니다. 삭제하면 되돌릴 수 없습니다.', rows.map((r) => r.content))))) return false
    try {
      const { deletedCount } = await remove.run(rows.map((r) => r.id))
      if (deletedCount === 0) toast.info('이미 삭제된 댓글입니다.')
      else toast.success(doneMessage('댓글', deletedCount, '삭제'))
      selection.clear()
      focusHead()
      return true
    } catch (e) {
      toast.error(errorMessage(e))
      return false
    }
  }

  const askDeletePost = async (p: PostRow) => {
    const noun = POST_NOUN[board]
    if (!(await confirm(deleteConfirm(noun, 1, `댓글 ${formatNumber(p.commentCount)}개도 함께 삭제됩니다. 삭제하면 되돌릴 수 없습니다.`, [p.title])))) return
    try {
      const { deletedCount } = await removePost.run([p.id])
      if (deletedCount === 0) toast.info(`이미 삭제된 ${noun}입니다.`)
      else toast.success(doneMessage(noun, deletedCount, '삭제'))
      setPost(null)
      selection.clear()
      focusHead()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const pickAll = async () => {
    try {
      selection.put((await selectAll.run()).items)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  /** 댓글 목록에는 글 제목만 있어, 그 제목으로 찾아 연다 (글 하나만 읽는 관리자 API 가 없다) */
  const findPost = useAction((c: CommentRow) => repos.boards.listPosts(board, { keyword: c.postTitle, pageSize: 50 }))
  const openPost = async (c: CommentRow) => {
    try {
      const found = (await findPost.run(c)).items.find((p) => p.id === c.postId)
      if (!found) return toast.error('원문을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.')
      setOpen(null)
      setPost(found)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const columns: Column<CommentRow>[] = [
    {
      key: 'content',
      header: '댓글',
      rowHeader: true,
      cell: (c) => (
        <RowTitle
          light
          buttonRef={rowRef(c.id)}
          onOpen={() => setOpen(c)}
          sub={compact && c.postTitle}
        >
          {c.content}
          {c.id === highlight && <span className="visually-hidden"> (대시보드에서 연 댓글)</span>}
        </RowTitle>
      ),
    },
    ...(compact ? [] : [{ key: 'post', header: '원문', width: '300px', nowrap: true, cell: (c: CommentRow) => <span className={s.soft}>{c.postTitle}</span> }]),
    {
      key: 'author',
      header: '작성자',
      width: '92px',
      nowrap: true,
      cell: (c) => (
        <>
          {c.authorName}
          {c.authorGeneration && <span className={s.muted}> {c.authorGeneration}기</span>}
        </>
      ),
    },
    { key: 'createdAt', header: '작성일', width: '114px', nowrap: true, cell: (c) => <span className={s.soft}>{formatWhen(c.createdAt)}</span> },
    {
      key: 'actions',
      header: '관리',
      hideHeader: true,
      width: '90px',
      align: 'end',
      cell: (c) => (
        <Button variant="secondary" size="xs" aria-label={`${c.authorName}의 댓글 삭제`} onClick={() => void askDelete([c])}>
          삭제
        </Button>
      ),
    },
  ]

  const pageAllPicked = !!items?.length && items.every((c) => selection.selected.has(c.id))
  const total = comments.data?.total ?? 0

  return (
    <section aria-labelledby={`${board}-comments`}>
      <h2 id={`${board}-comments`} ref={headRef} tabIndex={-1} className={`visually-hidden ${s.listHead}`}>
        댓글 목록
      </h2>
      {selection.rows.length > 0 ? (
        <BulkBar count={selection.rows.length} onClear={selection.clear} all={pageAllPicked && selection.rows.length < total ? { total, busy: selectAll.pending, onSelect: () => void pickAll() } : undefined}>
          <Button variant="dangerLine" size="sm" busy={remove.pending} onClick={() => void askDelete(selection.rows)}>
            댓글 {formatNumber(selection.rows.length)}개 삭제하기
          </Button>
        </BulkBar>
      ) : (
        <Toolbar end={<SearchBox label={`${BOARD_LABEL[board]} 댓글 검색`} placeholder="댓글 내용, 작성자 검색" value={cq} onSearch={(v) => change({ cq: v || null, cpage: null })} />} />
      )}
      <DataTable
        caption={`댓글 목록${comments.data ? `, ${comments.data.page}쪽` : ''}`}
        fixed
        columns={columns}
        rows={items}
        rowKey={(c) => c.id}
        loading={comments.isFetching}
        error={
          comments.isError && (
            <>
              {errorMessage(comments.error)}
              <Button variant="secondary" size="xs" onClick={() => void comments.refetch()}>
                다시 불러오기
              </Button>
            </>
          )
        }
        empty={
          cq ? (
            <EmptyState
              title="검색 결과가 없습니다"
              description="다른 검색어를 입력해 보세요."
              action={
                <Button variant="secondary" onClick={() => change({ cq: null, cpage: null })}>
                  검색어 삭제하기
                </Button>
              }
            />
          ) : (
            <EmptyState title="아직 댓글이 없습니다" />
          )
        }
        openKey={open?.id ?? (highlight || null)}
        onRowOpen={setOpen}
        selection={{ selected: selection.selected, onChange: (ids) => selection.change(ids, items ?? []), label: (c) => `${c.authorName}의 댓글 선택` }}
        minWidth={700}
        phone={(c) => <PhoneRow title={c.content} sub={`${authorText(c)}, ${formatWhen(c.createdAt)}`} onOpen={() => setOpen(c)} />}
        footer={
          comments.data && (
            <TablePager
              data={comments.data}
              label="댓글 목록 쪽"
              firstSize={BOARD_PAGE_SIZE}
              onPage={(n) => {
                change({ cpage: n })
                focusHead()
              }}
              onPageSize={(n) => change({ csize: n === BOARD_PAGE_SIZE ? null : n, cpage: null })}
            />
          )
        }
      />
      <CommentPanel
        comment={open}
        busy={remove.pending || findPost.pending}
        onClose={() => setOpen(null)}
        onOpenPost={(c) => void openPost(c)}
        onDelete={async (c) => {
          if (await askDelete([c])) setOpen(null)
        }}
      />
      <PostPanel post={post} deleting={removePost.pending} onClose={() => setPost(null)} onDelete={(p) => void askDeletePost(p)} />
    </section>
  )
}
