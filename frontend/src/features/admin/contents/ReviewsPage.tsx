import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useListParams } from '../boards/useListParams'
import type { Review } from '../data/contents/types'
import { errorMessage } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { screenById } from '../screens'
import { AdminImage, Button, DataTable, EmptyState, FilterTabs, PageHeader, PhoneRow, Switch, Toolbar, useToast, type Column } from '../ui'
import { ReviewPanel } from './ReviewPanel'
import { changedText } from './changed'
import { LoadError } from './shared'
import s from './contents.module.css'

type VisibilityFilter = 'all' | 'public' | 'private'

/**
 * P-ACT-03 활동 후기 (F-OPS-001, API-OPS-002 · 006 · 007). 비공개 포함 전부를 한 표에.
 * 줄의 [공개] 스위치 → 바로 공개 · 비공개, 줄 [수정] → 오른쪽 판에 기존 값, [후기 추가하기] → 빈 판.
 * 후기 삭제 API 는 없다: 홈페이지에서 내리려면 비공개 (2026-12-14 결정).
 */
export function ReviewsPage() {
  const repos = useAdminRepos()
  const toast = useToast()
  const lp = useListParams()
  const screen = screenById('P-ACT-03')
  const contents = useQuery({ queryKey: adminKeys.section('contents'), queryFn: () => repos.contents.get() })
  // 판은 열린 동안만 그린다 (열 때마다 새 입력 칸)
  const [panel, setPanel] = useState<{ review: Review | null } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const all = contents.data?.reviews
  const raw = lp.get('visibility')
  const visibility: VisibilityFilter = raw === 'public' || raw === 'private' ? raw : 'all'
  const open = all?.filter((r) => r.isPublic).length ?? 0
  const rows = all?.filter((r) => visibility === 'all' || r.isPublic === (visibility === 'public'))

  const toggle = async (r: Review) => {
    setBusy(r.reviewId)
    try {
      const saved = await repos.contents.updateReview(r.reviewId, { isPublic: !r.isPublic })
      toast.success(`${saved.name}의 후기를 ${saved.isPublic ? '공개했습니다' : '비공개로 바꿨습니다'}.`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const avatar = (r: Review) =>
    r.photoUrl && (
      <span className={s.avatar}>
        <AdminImage src={r.photoUrl} alt="" />
      </span>
    )
  const about = (r: Review) => `${r.cohort}기, ${r.part}`
  const publicSwitch = (r: Review) => <Switch checked={r.isPublic} label={`${r.name}의 후기 공개`} onText="공개" offText="비공개" busy={busy === r.reviewId} onChange={() => void toggle(r)} />
  const edit = (r: Review) => (
    <Button variant="secondary" size="xs" aria-haspopup="dialog" aria-label={`${r.name}의 후기 수정`} onClick={() => setPanel({ review: r })}>
      수정
    </Button>
  )

  const columns: Column<Review>[] = [
    {
      key: 'name',
      header: '이름',
      rowHeader: true,
      width: '176px',
      cell: (r) => (
        <span className={s.person}>
          {avatar(r)}
          <span className={s.personText}>
            <span className={s.name}>{r.name}</span>
            <span className={s.sub}>{about(r)}</span>
          </span>
        </span>
      ),
    },
    { key: 'content', header: '후기', cell: (r) => <span className={s.reviewText}>{r.content}</span> },
    { key: 'public', header: '공개', width: '126px', cell: publicSwitch },
    { key: 'actions', header: '관리', hideHeader: true, width: '86px', align: 'end', cell: edit },
  ]

  return (
    <>
      <PageHeader
        title={screen.title}
        description={screen.summary}
        actions={
          <Button aria-haspopup="dialog" onClick={() => setPanel({ review: null })}>
            후기 추가하기
          </Button>
        }
      />
      {contents.isError ? (
        <LoadError error={contents.error} onRetry={() => void contents.refetch()} />
      ) : (
        <>
          <Toolbar
            start={
              <FilterTabs<VisibilityFilter>
                label="공개 여부"
                options={[
                  { value: 'all', label: '전체', count: all?.length },
                  { value: 'public', label: '공개', count: all && open },
                  { value: 'private', label: '비공개', count: all && all.length - open },
                ]}
                value={visibility}
                onChange={(v) => lp.set({ visibility: v === 'all' ? null : v })}
              />
            }
            end={contents.data && <p className={s.note}>{changedText(contents.data.lastModified.reviews)}</p>}
          />
          <DataTable
            caption="활동 후기 목록"
            fixed
            columns={columns}
            rows={rows}
            rowKey={(r) => r.reviewId}
            loading={contents.isFetching}
            onRowOpen={(r) => setPanel({ review: r })}
            openKey={panel?.review?.reviewId}
            empty={
              all?.length ? (
                <EmptyState
                  title={visibility === 'public' ? '공개한 후기가 없습니다' : '비공개 후기가 없습니다'}
                  description={visibility === 'public' ? '작성자가 동의한 후기를 공개해 주세요.' : '공개를 끈 후기가 여기에 표시됩니다.'}
                  action={
                    <Button variant="secondary" onClick={() => lp.set({ visibility: null })}>
                      전체 후기 보기
                    </Button>
                  }
                />
              ) : (
                <EmptyState title="아직 후기가 없습니다" description="작성자가 공개에 동의한 후기를 추가해 주세요." />
              )
            }
            minWidth={680}
            phone={(r) => (
              <PhoneRow
                media={avatar(r)}
                title={r.name}
                sub={about(r)}
                end={publicSwitch(r)}
                actions={
                  <>
                    <p className={s.phoneText}>{r.content}</p>
                    {edit(r)}
                  </>
                }
              />
            )}
          />
        </>
      )}
      {panel && (
        <ReviewPanel
          review={panel.review}
          onClose={() => setPanel(null)}
          onSaved={(message) => {
            setPanel(null)
            toast.success(message)
          }}
        />
      )}
    </>
  )
}
