import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { TEAMS_EXAMPLE, TEAMS_LOAD, TEAMS_POST, TEAMS_TOP, TEAMS_WRITE } from '@/content/teams'
import { useAuth } from '@/features/auth/authContext'
import { loginPath } from '@/features/auth/session'
import { usePageTitle } from '@/hooks/usePageTitle'
import { TeamsError } from './data/repository'
import { useTeamPost } from './data/teamsRepo'
import type { TeamPost } from './data/types'
import { BackLink, EndNotice, LoadState, SampleLine, type FromList } from './parts'
import { PostForm } from './PostForm'
import s from './teams.module.css'

/**
 * 모집 글 쓰기 (/teams/write) · 수정 (/teams/:postId/edit), P-TEM-002, 2026-12-23 새 디자인.
 * - 로그인한 회원만 (F-BRD-003 규칙 6): 로그인 전에 주소로 들어오면 로그인 화면으로 갔다가 이 주소로 돌아온다. 작성자는 로그인한 이름.
 * - 수정: 로그인한 작성자만 (F-AUTH-002). 모집 상태(모집 중 · 마감)도 바꿀 수 있다.
 * 양식은 PostForm. 여기는 누가 어떤 글을 여는지만 정한다.
 */
export function TeamsWritePage({ mode }: { mode: 'create' | 'edit' }) {
  usePageTitle(mode === 'edit' ? TEAMS_WRITE.editTitle : TEAMS_WRITE.title, TEAMS_TOP.title)
  return <LoginGate>{mode === 'create' ? <Create /> : <Edit />}</LoginGate>
}

/** 로그인 전이면 로그인 화면으로 (로그인하면 이 주소로 돌아온다). 로그인을 되찾는 중에는 기다린다 */
function LoginGate({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const guest = status === 'guest'
  useEffect(() => {
    if (guest) navigate(loginPath(pathname + search), { replace: true })
  }, [guest, navigate, pathname, search])
  if (status === 'loading' || guest)
    return (
      <div className={`container ${s.waiting}`}>
        <p className="visually-hidden" role="status">
          {TEAMS_WRITE.checking}
        </p>
      </div>
    )
  return children
}

function Create() {
  const [posted, setPosted] = useState<{ id: string } | null>(null)
  if (posted)
    return (
      <EndNotice title={TEAMS_WRITE.done.title} body={TEAMS_WRITE.done.body}>
        {/* 뒤로 가기로 빈 글쓰기 화면에 돌아오지 않게 이 화면을 글로 바꾼다 */}
        <Link className="btn-primary" to={`/teams/${posted.id}`} replace>
          {TEAMS_WRITE.done.view}
        </Link>
        <Link className="btn-plain" to="/teams" replace>
          {TEAMS_LOAD.back}
        </Link>
      </EndNotice>
    )
  return (
    <Page back="/teams" backLabel={TEAMS_POST.back} title={TEAMS_WRITE.title}>
      <PostForm back="/teams" onDone={setPosted} />
    </Page>
  )
}

/**
 * 수정: 글을 불러와 로그인한 작성자(isMine)일 때만 양식을 연다.
 * 한 번 열면 그 글로 양식을 고정한다: 쓰는 중에 로그인이 끝나 다시 불러온 글이 isMine false 가 되어도 쓴 내용이 사라지지 않게.
 */
function Edit() {
  const { postId = '' } = useParams()
  const post = useTeamPost(postId)
  const navigate = useNavigate()
  const from = (useLocation().state as FromList | null)?.from
  const [opened, setOpened] = useState<TeamPost | null>(null)
  if (!opened && post.data?.isMine) setOpened(post.data)
  const back = `/teams/${postId}`

  if (opened)
    return (
      <Page back={back} backLabel={TEAMS_WRITE.backToPost} title={TEAMS_WRITE.editTitle}>
        <PostForm key={opened.id} post={opened} back={back} onDone={() => navigate(back, { replace: true, state: { from, flash: TEAMS_POST.saved } satisfies FromList })} />
      </Page>
    )
  if (post.error instanceof TeamsError)
    return (
      <EndNotice title={TEAMS_LOAD.gone.title} body={TEAMS_LOAD.gone.body}>
        <Link className="btn-primary" to="/teams">
          {TEAMS_LOAD.back}
        </Link>
      </EndNotice>
    )
  if (post.data)
    return (
      <EndNotice title={TEAMS_WRITE.notAuthor.title} body={TEAMS_WRITE.notAuthor.body}>
        <Link className="btn-primary" to={back}>
          {TEAMS_WRITE.backToPost}
        </Link>
      </EndNotice>
    )
  return (
    <Page back={back} backLabel={TEAMS_WRITE.backToPost} title={TEAMS_WRITE.editTitle}>
      <LoadState query={post} lines={3} />
    </Page>
  )
}

function Page({ back, backLabel, title, children }: { back: string; backLabel: string; title: string; children: ReactNode }) {
  return (
    <div className="container">
      <div className={s.writing}>
        <BackLink to={back}>{backLabel}</BackLink>
        <h1>{title}</h1>
        <SampleLine text={TEAMS_EXAMPLE.write} />
        {children}
      </div>
    </div>
  )
}
