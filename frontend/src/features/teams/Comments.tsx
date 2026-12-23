import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { TEAMS_COMMENT, TEAMS_ERRORS, TEAMS_LOAD, TEAMS_POST } from '@/content/teams'
import { useAuth, useHoldOnExpiry } from '@/features/auth/authContext'
import { loginPath } from '@/features/auth/session'
import { fieldAria } from '@/features/form/fieldAria'
import { ErrorText } from '@/features/form/fields'
import f from '@/features/form/fields.module.css'
import { fill } from '@/features/home/homeData'
import { errorText } from './data/repository'
import { COMMENT_MAX, authorLabel, commentError, countOf, dayOf, timeAgo } from './data/rules'
import { useAddComment, useTeamComments } from './data/teamsRepo'
import type { TeamPost } from './data/types'
import { Avatar } from './parts'
import s from './teams.module.css'

/**
 * 댓글 (작성 순서). 로그인한 회원만 쓰고 (API-BRD-008), 작성자는 로그인한 이름으로 자동 표시.
 * 수정 · 삭제는 없다 (부적절한 댓글은 운영진이 지운다). 로그인 전이면 로그인하고 이 글로 돌아오는 버튼.
 * 쓰는 중에 로그인 1시간이 끝나도 쓴 내용은 그대로 둔다 (F-AUTH-001 규칙 6).
 */
export function Comments({ post, now }: { post: TeamPost; now: number }) {
  const comments = useTeamComments(post.id)
  const auth = useAuth()
  const canWrite = auth.status === 'member' || auth.status === 'expired'
  const { pathname } = useLocation()
  const list = comments.data ?? []
  const owner = authorLabel(post.author)
  return (
    <section className={s.comments} aria-labelledby="comments-title">
      <h2 id="comments-title">
        {TEAMS_COMMENT.title} {comments.data?.length ?? post.commentCount}
      </h2>
      {comments.isError ? (
        <p className={s.noComment} role="alert">
          {TEAMS_LOAD.comments.failed}{' '}
          <button type="button" className="link-text" onClick={() => void comments.refetch()}>
            {TEAMS_LOAD.failed.retry}
          </button>
        </p>
      ) : comments.isPending ? (
        <p className={s.noComment}>{TEAMS_LOAD.comments.loading}</p>
      ) : list.length === 0 ? (
        <p className={s.noComment}>{canWrite && post.status === '모집중' ? TEAMS_COMMENT.noneAsk : TEAMS_COMMENT.none}</p>
      ) : (
        <ol className={s.commentList}>
          {list.map((c) => (
            <li key={c.id}>
              <Avatar author={c.author} />
              <div>
                <p className={s.commentBy}>
                  <b>{authorLabel(c.author)}</b>
                  {authorLabel(c.author) === owner && <span className={s.tag}>{TEAMS_COMMENT.owner}</span>}
                  <time dateTime={c.createdAt} title={dayOf(c.createdAt)}>
                    {timeAgo(c.createdAt, now)}
                  </time>
                </p>
                <p className={s.commentText}>{c.content}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <div id="comment-write" className={s.commentWrite}>
        {canWrite ? (
          <CommentForm postId={post.id} />
        ) : auth.status === 'guest' ? (
          <>
            <p>{TEAMS_COMMENT.membersOnly}</p>
            <Link className={`btn-secondary ${s.small}`} to={loginPath(pathname)}>
              {TEAMS_POST.loginComment}
            </Link>
          </>
        ) : null}
      </div>
    </section>
  )
}

function CommentForm({ postId }: { postId: string }) {
  const add = useAddComment()
  const { user } = useAuth()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const n = countOf(text)
  useHoldOnExpiry(n > 0)

  const submit = () => {
    if (add.isPending) return
    const found = commentError(text)
    setDone(false)
    setError(found ?? '')
    if (found) return document.getElementById('comment')?.focus()
    add.mutate(
      { postId, content: text },
      {
        onSuccess: () => {
          setText('')
          setDone(true)
        },
        onError: (e) => setError(errorText(e, TEAMS_ERRORS.commentFailed)),
      },
    )
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <label htmlFor="comment" className={s.label}>
        {TEAMS_COMMENT.label}
      </label>
      <textarea
        id="comment"
        rows={3}
        className={f.input}
        value={text}
        {...fieldAria('comment', error, true)}
        onChange={(e) => {
          setText(e.target.value)
          setError('')
          setDone(false)
        }}
      />
      <div className={s.under}>
        <div id="comment-desc">
          {error && (
            <span role="alert">
              <ErrorText>{error}</ErrorText>
            </span>
          )}
          {user && (
            <span className={s.help}>
              {TEAMS_COMMENT.help.map((line) => (
                <span key={line}>{fill(line, { name: user.name })} </span>
              ))}
            </span>
          )}
        </div>
        <span data-over={n > COMMENT_MAX || undefined}>{fill(TEAMS_COMMENT.count, { n, max: COMMENT_MAX })}</span>
      </div>
      <div className={s.commentFoot}>
        <p role="status">{done && TEAMS_COMMENT.done}</p>
        <button type="submit" className={`btn-secondary ${s.small}`} aria-disabled={add.isPending || undefined}>
          {TEAMS_COMMENT.submit}
        </button>
      </div>
    </form>
  )
}
