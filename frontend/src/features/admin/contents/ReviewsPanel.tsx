import { useState } from 'react'
import type { Review, SiteContent } from '../data/contents/types'
import { errorMessage } from '../data/common/errors'
import { useAdminRepos } from '../data/useAdminData'
import { AdminImage, Button, DataTable, EmptyState, Panel, Switch, useToast, type Column } from '../ui'
import { useCompactTable } from '../boards/listHooks'
import { ReviewDialog } from './ReviewDialog'
import { publicSummary } from './reviewForm'
import { ChangeLine, DefaultAvatar, IconPlus } from './shared'
import s from './contents.module.css'

/**
 * 지난 기수 리뷰 (F-OPS-001, 팝업 P-ACT-02): 비공개 포함 전부.
 * 줄의 [공개] 스위치 → 바로 공개 · 비공개 (API-OPS-007 isPublic), 줄 [수정] → 기존 값이 채워진 팝업, [리뷰 추가] → 빈 팝업.
 * 리뷰 삭제 API 는 없다: 홈에서 내리려면 비공개 (2026-12-14 결정).
 */
export function ReviewsPanel({ data }: { data: SiteContent }) {
  const repos = useAdminRepos()
  const toast = useToast()
  // 팝업은 열린 동안만 그린다 (열 때마다 새 입력 칸)
  const [dialog, setDialog] = useState<{ review: Review | null } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const compact = useCompactTable()

  const toggle = async (r: Review) => {
    setBusy(r.reviewId)
    try {
      const saved = await repos.contents.updateReview(r.reviewId, { isPublic: !r.isPublic })
      toast.success(saved.isPublic ? `${saved.name}의 리뷰를 공개했습니다. 홈 리뷰 영역에 보입니다.` : `${saved.name}의 리뷰를 비공개로 바꿨습니다. 홈에서 숨깁니다.`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const columns: Column<Review>[] = [
    {
      key: 'photo',
      header: '사진',
      width: compact ? '64px' : '72px',
      cell: (r) => (
        <span className={s.avatar}>
          {r.photoUrl ? <AdminImage src={r.photoUrl} alt="" /> : <DefaultAvatar />}
          <span className="visually-hidden">{r.photoUrl ? '사진 있음' : '사진 없음 (기본 이미지)'}</span>
        </span>
      ),
    },
    ...(compact
      ? [
          // 좁을 때: 이름 아래 기수 · 트랙/파트
          {
            key: 'name',
            header: '이름 · 기수 · 트랙',
            rowHeader: true,
            width: '152px',
            cell: (r: Review) => (
              <span className={s.stack}>
                <span className={s.nowrap}>{r.name}</span>
                <span className={s.sub}>{`${r.cohort}기 · ${r.part}`}</span>
              </span>
            ),
          },
        ]
      : [
          { key: 'cohort', header: '기수', width: '72px', nowrap: true, cell: (r: Review) => `${r.cohort}기` },
          { key: 'name', header: '이름', rowHeader: true, width: '128px', cell: (r: Review) => <span className={s.nowrap}>{r.name}</span> },
          { key: 'part', header: '트랙 / 파트', width: '120px', cell: (r: Review) => r.part },
        ]),
    { key: 'content', header: '후기', cell: (r) => <span className={s.reviewText}>{r.content}</span> },
    {
      key: 'public',
      header: '공개',
      width: compact ? '104px' : '112px',
      cell: (r) => <Switch checked={r.isPublic} label={`${r.name}의 리뷰 공개`} onText="공개" offText="비공개" busy={busy === r.reviewId} onChange={() => void toggle(r)} />,
    },
    {
      key: 'actions',
      header: '관리',
      hideHeader: true,
      width: '80px',
      align: 'end',
      cell: (r) => (
        <Button variant="secondary" size="xs" aria-haspopup="dialog" aria-label={`${r.name}의 리뷰 수정`} onClick={() => setDialog({ review: r })}>
          수정
        </Button>
      ),
    },
  ]

  return (
    <Panel
      flush
      title="지난 기수 리뷰"
      description={<ChangeLine stamp={data.lastModified.reviews} prefix={<>{`${publicSummary(data.reviews)} · `}</>} />}
      actions={
        <Button variant="secondary" aria-haspopup="dialog" onClick={() => setDialog({ review: null })}>
          <IconPlus />
          리뷰 추가
        </Button>
      }
    >
      <p className={`${s.note} ${s.flushNote}`}>공개로 둔 리뷰만 홈에 보입니다. 후기 주인공의 동의를 받은 후기만 등록합니다. 홈에서 내리려면 공개를 꺼 주세요.</p>
      {/* 판(flush) 아래 둥근 모서리 안으로 표를 잘라 넣는다 */}
      <div className={s.focusBox}>
        <DataTable
          caption={`지난 기수 리뷰 ${data.reviews.length}개`}
          columns={columns}
          rows={data.reviews}
          rowKey={(r) => r.reviewId}
          rowTone={(r) => (r.isPublic ? undefined : 'muted')}
          empty={<EmptyState title="등록한 리뷰가 없습니다." description="리뷰가 없으면 홈의 리뷰 영역이 숨겨집니다. [리뷰 추가]로 첫 리뷰를 올려 주세요." />}
          minWidth={compact ? 600 : 780}
          bare
        />
      </div>
      {dialog && (
        <ReviewDialog
          review={dialog.review}
          onClose={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null)
            toast.success(message)
          }}
        />
      )}
    </Panel>
  )
}
