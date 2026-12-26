import { useRef, useState } from 'react'
import { dueBadge, partsLabel } from '@/features/teams/data/rules'
import { useToday } from '@/hooks/useToday'
import { startDownload } from '@/lib/download'
import { PERIOD_CATEGORIES, type CommunityCategory, type PostRow } from '../data/boards/types'
import { errorMessage } from '../data/common/errors'
import type { FileRef } from '../data/common/types'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath } from '../screens'
import { Button, ButtonLink, Dialog, Facts, FileList, StatusBadge, formatDateTime, formatDaySpan, formatNumber, useToast } from '../ui'
import { ADMIN_BOARDS_LIVE, ADMIN_SAMPLE } from '../sample'
import { POST_NOUN, authorText } from './display'
import { useAction } from './useAction'
import s from './boards.module.css'

/** 모집 상태: '모집 중' + 남은 날 · '마감' */
export function RecruitState({ post }: { post: PostRow }) {
  const today = useToday()
  if (!post.recruitStatus) return <>-</>
  const open = post.recruitStatus === '모집중'
  return (
    <span className={s.recruit}>
      <StatusBadge tone={open ? 'success' : 'muted'}>{open ? '모집 중' : '마감'}</StatusBadge>
      {open && post.endDate && <span className={s.sub}>{dueBadge(post.endDate, post.recruitStatus, today).label}</span>}
    </span>
  )
}

/**
 * 글 한 개 자세히 (오른쪽 판). 지울지 판단할 수 있게 목록에 없는 내용 · 기간 · 첨부 · 기록을 보여 준다.
 * 명세에 따로 화면 ID 가 없는 보조 화면: 목록 한 줄(PostRow)을 그대로 보여 주므로 따로 불러오지 않는다.
 */
export function PostPanel({ post, onClose, onDelete, deleting }: { post: PostRow | null; onClose: () => void; onDelete: (post: PostRow) => void; deleting: boolean }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  // 닫히는 동안에도 마지막 글을 그대로 두어 판이 빈 채로 접히지 않게 (렌더 중에 맞추기)
  const [last, setLast] = useState<PostRow | null>(post)
  if (post && post !== last) setLast(post)
  const p = post ?? last
  const repos = useAdminRepos()
  const toast = useToast()
  const urlOf = useAction((file: FileRef) => repos.uploads.downloadUrl(file))
  const download = async (file: FileRef) => {
    try {
      startDownload(await urlOf.run(file), file.name)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }
  if (!p) return null
  const teams = p.board === 'teams'
  const noun = POST_NOUN[p.board]
  const hasPeriod = !!p.startDate && (teams || PERIOD_CATEGORIES.includes(p.category as CommunityCategory))

  return (
    <Dialog
      open={!!post}
      onClose={onClose}
      size="side"
      title={p.title}
      initialFocus={closeRef}
      footer={
        <>
          <Button ref={closeRef} variant="ghost" onClick={onClose}>
            닫기
          </Button>
          <Button variant="dangerLine" busy={deleting} onClick={() => onDelete(p)}>
            {noun} 삭제하기
          </Button>
          {p.byAdmin && (
            <ButtonLink variant="secondary" to={adminPath.communityWrite(p.id)}>
              {noun} 수정하기
            </ButtonLink>
          )}
        </>
      }
    >
      <Facts
        items={[
          teams && ['모집', <RecruitState key="r" post={p} />],
          teams && hasPeriod && ['모집 기간', formatDaySpan(p.startDate!, p.endDate)],
          teams && ['모집 파트', partsLabel(p.parts ?? [])],
          teams && ['모집 인원', p.headcount ? `${p.headcount}명` : '제한 없음'],
          ['분류', p.category],
          !teams && ['일정', hasPeriod ? formatDaySpan(p.startDate!, p.endDate) : null],
          ['작성자', p.posted?.name ?? authorText(p)],
          [teams ? '작성일' : '게시일', formatDateTime(p.createdAt)],
          p.edited && ['마지막 수정', `${formatDateTime(p.edited.at)}, ${p.edited.name}`],
          (teams || ADMIN_SAMPLE) && ['조회, 댓글', `조회 ${formatNumber(p.views)}, 댓글 ${formatNumber(p.commentCount)}`],
          !teams && !ADMIN_SAMPLE && ADMIN_BOARDS_LIVE && ['조회', `${formatNumber(p.views)}회`],
        ]}
      />
      {/* 내용은 초점을 받는다: 길어서 판이 스크롤될 때 키보드로도 넘겨 읽게 */}
      <section className={s.content} tabIndex={0} aria-label={`${noun} 내용`}>
        {p.content}
      </section>
      {p.attachments.length > 0 && (
        <div className={s.attached}>
          <FileList files={p.attachments} label="첨부파일" downloading={urlOf.pending} onDownload={(f) => void download(f)} />
        </div>
      )}
      {p.byAdmin && <p className={s.note}>홈페이지에는 작성자가 '운영진'으로 표시됩니다.</p>}
    </Dialog>
  )
}
