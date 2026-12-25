import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { TEAMS_ERRORS, TEAMS_LIST, TEAMS_LOAD, TEAMS_POST, TEAMS_REMOVE, TEAMS_TOP } from '@/content/teams'
import { Dialog } from '@/features/common/Dialog'
import { ErrorText } from '@/features/form/fields'
import { fill } from '@/features/home/homeData'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useToday } from '@/hooks/useToday'
import { Comments } from './Comments'
import { ContactArea } from './ContactArea'
import { TeamsError, errorText } from './data/repository'
import { authorLabel, bodyBlocks, dayOf, partsLabel, periodLabel, sizeLabel, timeAgo } from './data/rules'
import { teamsKeys, useAdjacent, useRemovePost, useTeamComments, useTeamPost, useTeamsList, useTeamsRepo } from './data/teamsRepo'
import type { Attachment, PostBrief, TeamPost } from './data/types'
import { BackLink, DueTag, EndNotice, Icon, LoadState, PostRows, PostTop, type FromList } from './parts'
import s from './teams.module.css'

/**
 * 모집 글 보기 (/teams/:postId, P-TEM-003, 2026-12-23 새 디자인). 한 단(760).
 * 배지 · 제목 → 모집 조건 표 → 본문 → 첨부 → 할 일 하나(연락하기 · 내 글이면 모집 마감하기) → 댓글 → 이전 · 다음 글 → 모집 중인 다른 글.
 * 들어올 때마다 조회수 +1. 수정 · 삭제 · 마감은 로그인한 작성자에게만 보인다 (F-AUTH-002, 서버가 준 isMine).
 */
export function TeamsPostPage() {
  const { postId = '' } = useParams()
  const post = useTeamPost(postId)
  const [removed, setRemoved] = useState<{ id: string; comments: number } | null>(null)
  usePageTitle(post.data?.title, TEAMS_TOP.title)
  const navigate = useNavigate()
  const { from = '', direct } = (useLocation().state as FromList | null) ?? {}
  const listPath = `/teams${from}`
  const gone = post.error instanceof TeamsError && (post.error.code === 'DELETED' || post.error.code === 'NOT_FOUND')
  useViewCount(postId, post.isSuccess)

  const justRemoved = removed?.id === postId ? removed : null
  if (justRemoved || gone) {
    const text = !justRemoved ? TEAMS_LOAD.gone : { title: TEAMS_REMOVE.done.title, body: justRemoved.comments ? TEAMS_REMOVE.done.body : TEAMS_REMOVE.done.bodyPlain }
    return (
      <EndNotice key={justRemoved ? 'removed' : 'gone'} {...text}>
        <Link className="btn-primary" to={listPath}>
          {TEAMS_LOAD.back}
        </Link>
      </EndNotice>
    )
  }
  return (
    <div className="container">
      <div className={s.post}>
        <PostTop>
          {/* 목록에서 바로 왔으면 뒤로 가기로: 보던 자리까지 그대로 돌아간다 */}
          <BackLink
            to={listPath}
            onClick={(e) => {
              if (!direct || e.metaKey || e.ctrlKey || e.shiftKey) return
              e.preventDefault()
              navigate(-1)
            }}
          >
            {TEAMS_POST.back}
          </BackLink>
        </PostTop>
        {post.data ? <PostView key={post.data.id} post={post.data} from={from} onRemoved={(comments) => setRemoved({ id: postId, comments })} /> : <LoadState query={post} lines={3} />}
      </div>
    </div>
  )
}

/** 들어올 때 한 번 조회수 +1 (개발 화면의 두 번 실행에도 한 번). 실제 서버는 글을 줄 때 스스로 센다 */
function useViewCount(postId: string, ready: boolean) {
  const repo = useTeamsRepo()
  const qc = useQueryClient()
  const counted = useRef<string | null>(null)
  useEffect(() => {
    if (!repo.countView || !ready || counted.current === postId) return
    counted.current = postId
    repo
      .countView(postId)
      .then((views) => qc.setQueriesData<TeamPost>({ queryKey: teamsKeys.postAll(postId) }, (p) => (p ? { ...p, views } : p)))
      .catch(() => {})
  }, [ready, postId, repo, qc])
}

function PostView({ post, from, onRemoved }: { post: TeamPost; from: string; onRemoved: (comments: number) => void }) {
  const remove = useRemovePost()
  const { terms } = useTeamsRepo().can
  const comments = useTeamComments(post.id).data?.length ?? post.commentCount ?? 0
  const today = useToday()
  const [now] = useState(() => Date.now())
  const flash = (useLocation().state as FromList | null)?.flash
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState('')
  const close = () => {
    setAsking(false)
    setFailed('')
  }
  const confirmRemove = () => {
    setFailed('')
    remove.mutate({ id: post.id }, { onSuccess: () => onRemoved(comments), onError: (e) => setFailed(errorText(e, TEAMS_ERRORS.removeFailed)) })
  }

  return (
    <article aria-labelledby="post-title">
      <header className={s.head}>
        <p className={s.headTags}>
          <DueTag post={post} today={today} big />
          {post.category}
        </p>
        <h1 id="post-title">{post.title}</h1>
        <div className={s.headInfo}>
          <p>
            <time dateTime={post.createdAt} title={dayOf(post.createdAt)}>
              {timeAgo(post.createdAt, now)}
            </time>
            <span>{fill(TEAMS_LIST.views, { n: post.views })}</span>
            {post.edited && <span>{TEAMS_POST.edited}</span>}
          </p>
          {post.isMine && (
            <div className={s.own}>
              <Link className="btn-plain" to={`/teams/${post.id}/edit`} state={{ from } satisfies FromList}>
                {TEAMS_POST.edit}
              </Link>
              <button type="button" className="btn-plain" onClick={() => setAsking(true)}>
                {TEAMS_POST.remove}
              </button>
            </div>
          )}
        </div>
        {flash && (
          <p className={s.flash} role="status">
            {flash}
          </p>
        )}
      </header>

      <dl className={s.facts}>
        <Fact name={TEAMS_POST.period}>{periodLabel(post.startDate, post.endDate, today)}</Fact>
        {terms && <Fact name={TEAMS_POST.parts}>{partsLabel(post.parts)}</Fact>}
        {terms && <Fact name={TEAMS_POST.people}>{post.headcount ? fill(TEAMS_POST.peopleN, { n: post.headcount }) : TEAMS_POST.peopleAny}</Fact>}
        <Fact name={TEAMS_POST.author}>{authorLabel(post.author)}</Fact>
      </dl>

      <div className={s.body}>
        {bodyBlocks(post.content).map((b, i) =>
          b.kind === 'ul' ? (
            <ul key={i} data-gap={b.gap || undefined}>
              {b.lines.map((line, j) => (
                <li key={j}>{line}</li>
              ))}
            </ul>
          ) : (
            <p key={i} data-gap={b.gap || undefined}>
              {b.lines.join('\n')}
            </p>
          ),
        )}
      </div>

      {post.attachments.length > 0 && <Files files={post.attachments} />}

      <ContactArea post={post} from={from} today={today} />
      <Comments post={post} now={now} />
      <Neighbors id={post.id} from={from} />
      <Others post={post} from={from} today={today} now={now} />

      <Dialog open={asking} onClose={close} title={TEAMS_REMOVE.title} body={[comments ? fill(TEAMS_REMOVE.bodyComments, { n: comments }) : TEAMS_REMOVE.body]} error={failed}>
        <button type="button" className="btn-plain" data-autofocus="" onClick={close}>
          {TEAMS_REMOVE.stay}
        </button>
        <button type="button" className="btn-primary btn-danger" aria-disabled={remove.isPending || undefined} onClick={remove.isPending ? undefined : confirmRemove}>
          {TEAMS_REMOVE.ok}
        </button>
      </Dialog>
    </article>
  )
}

function Fact({ name, children }: { name: string; children: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** 첨부파일. 받을 주소는 누를 때 저장소에 묻는다 (서버 주소는 5분만 쓸 수 있다) */
function Files({ files }: { files: readonly Attachment[] }) {
  const repo = useTeamsRepo()
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)
  const download = async (file: Attachment) => {
    if (busy) return
    setBusy(true)
    setFailed('')
    try {
      const a = document.createElement('a')
      a.href = await repo.fileUrl(file)
      a.download = file.name
      a.click()
    } catch (e) {
      setFailed(errorText(e, fill(TEAMS_ERRORS.downloadFailed, { file: file.name })))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={s.files} aria-labelledby="files-title">
      <h2 id="files-title">{TEAMS_POST.files}</h2>
      <ul className={s.fileList}>
        {files.map((f) => (
          <li key={f.id}>
            <Icon name="doc" size={22} />
            <b>{f.name}</b>
            <span>{sizeLabel(f.size)}</span>
            <button type="button" className="btn-plain" aria-label={`${f.name} ${TEAMS_POST.download}`} aria-disabled={busy || undefined} onClick={() => void download(f)}>
              {TEAMS_POST.download}
            </button>
          </li>
        ))}
      </ul>
      <p role="alert">{failed && <ErrorText>{failed}</ErrorText>}</p>
    </section>
  )
}

/** 이전 글(더 오래된) · 다음 글(더 새로운). 폰에서는 '모집 중인 다른 글'이 바로 이어져서 뺀다 */
function Neighbors({ id, from }: { id: string; from: string }) {
  const adj = useAdjacent(id).data
  if (!adj?.prev && !adj?.next) return null
  const item = (label: string, p: PostBrief | null) =>
    p && (
      <li>
        <Link to={`/teams/${p.id}`} state={{ from } satisfies FromList}>
          <span>{label}</span>
          <b>{p.title}</b>
        </Link>
      </li>
    )
  return (
    <nav className={s.near} aria-label={TEAMS_POST.near}>
      <ul>
        {item(TEAMS_POST.next, adj.next)}
        {item(TEAMS_POST.prev, adj.prev)}
      </ul>
    </nav>
  )
}

/** 지금 모집 중인 다른 글 3개. 같은 분류를 먼저 */
function Others({ post, from, today, now }: { post: TeamPost; from: string; today: string; now: number }) {
  const open = useTeamsList({ status: '모집중', page: 1 }).data?.items.filter((p) => p.id !== post.id) ?? []
  const posts = [...open.filter((p) => p.category === post.category), ...open.filter((p) => p.category !== post.category)].slice(0, 3)
  if (posts.length === 0) return null
  return (
    <section className={s.others} aria-labelledby="others-title">
      <div>
        <h2 id="others-title">{TEAMS_POST.others}</h2>
        <Link className="btn-plain" to="/teams">
          {TEAMS_POST.seeAll}
        </Link>
      </div>
      <PostRows posts={posts} from={from} today={today} now={now} brief />
    </section>
  )
}
