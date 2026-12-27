import { useRef, useState } from 'react'
import type { CommentRow } from '../data/boards/types'
import { Button, Dialog, Facts, formatDateTime } from '../ui'
import { authorText } from './display'
import s from './boards.module.css'

/** 댓글 한 개 자세히 (오른쪽 판): 전체 내용과 어느 글에 달렸는지. [원문 보기]는 그 글을 같은 자리에 연다 */
export function CommentPanel({ comment, onClose, onDelete, onOpenPost, busy }: { comment: CommentRow | null; onClose: () => void; onDelete: (c: CommentRow) => void; onOpenPost: (c: CommentRow) => void; busy: boolean }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  // 닫히는 동안에도 마지막 댓글을 그대로 둔다 (PostPanel 과 같다)
  const [last, setLast] = useState<CommentRow | null>(comment)
  if (comment && comment !== last) setLast(comment)
  const c = comment ?? last
  if (!c) return null
  return (
    <Dialog
      open={!!comment}
      onClose={onClose}
      size="side"
      title="댓글"
      initialFocus={closeRef}
      footer={
        <>
          <Button ref={closeRef} variant="ghost" onClick={onClose}>
            닫기
          </Button>
          <Button variant="dangerLine" busy={busy} onClick={() => onDelete(c)}>
            댓글 삭제하기
          </Button>
        </>
      }
    >
      <p className={s.comment}>{c.content}</p>
      <Facts
        items={[
          ['작성자', authorText(c)],
          ['작성일', formatDateTime(c.createdAt)],
          ['원문', c.postTitle],
        ]}
      />
      <div className={s.toPost}>
        <Button variant="secondary" onClick={() => onOpenPost(c)}>
          원문 보기
        </Button>
      </div>
    </Dialog>
  )
}
