import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { TEAMS_ERRORS, TEAMS_EXAMPLE, TEAMS_POST } from '@/content/teams'
import { useAuth } from '@/features/auth/authContext'
import { loginPath } from '@/features/auth/session'
import { ErrorText } from '@/features/form/fields'
import { daysUntil } from '@/lib/date'
import { errorText } from './data/repository'
import { contactAction, isExampleLink } from './data/rules'
import { TEAMS_SAMPLE, useUpdatePost } from './data/teamsRepo'
import type { RecruitStatus, TeamPost, Ymd } from './data/types'
import { Icon, type FromList } from './parts'
import s from './teams.module.css'

/** 안내 한 줄이 보이는 시간 */
const SAY_MS = 4000

/** 댓글 칸으로 내려가 바로 쓸 수 있게 한다 */
function goToComment() {
  const el = document.getElementById('comment')
  el?.scrollIntoView({ block: 'center', behavior: 'instant' })
  el?.focus({ preventScroll: true })
}

/**
 * 글 아래에서 할 일 하나.
 * - 남의 글: 연락 링크가 있으면 '오픈채팅으로 연락하기', 없으면 '댓글로 연락하기'(로그인 전에는 '로그인하고 댓글 쓰기'). 마감했으면 안내만
 * - 내 글: '모집 마감하기' · 마감했으면 '다시 모집하기' · 마감일이 지났으면 '마감일 바꾸기'
 * 폰에서는 연락 버튼이 화면 밖일 때 아래에 고정 줄로도 보인다.
 */
export function ContactArea({ post, from, today }: { post: TeamPost; from: string; today: Ymd }) {
  const areaRef = useRef<HTMLDivElement>(null)
  const guest = useAuth().status === 'guest'
  const { pathname } = useLocation()
  const update = useUpdatePost()
  const [said, setSaid] = useState('')
  const [failed, setFailed] = useState('')
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const say = (text: string) => {
    setSaid(text)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setSaid(''), SAY_MS)
  }

  const open = post.status === '모집중'
  const setStatus = (status: RecruitStatus) => {
    setFailed('')
    const { category, title, startDate, endDate, parts, headcount, contactUrl, content } = post
    update.mutate(
      { id: post.id, input: { category, title, startDate, endDate, parts, headcount, contactUrl, content, attachmentIds: post.attachments.map((a) => a.id), status } },
      { onSuccess: () => status === '모집중' && say(TEAMS_POST.reopened), onError: (e) => setFailed(errorText(e, TEAMS_ERRORS.statusFailed)) },
    )
  }
  const copy = () =>
    navigator.clipboard.writeText(window.location.href).then(
      () => say(TEAMS_POST.copied),
      () => say(TEAMS_POST.copyFailed),
    )

  const url = post.contactUrl
  const contact = !open || post.isMine ? null : url && TEAMS_SAMPLE && isExampleLink(url) ? (
    <button type="button" className="btn-primary" onClick={() => say(TEAMS_EXAMPLE.contact)}>
      {contactAction(url)}
    </button>
  ) : url ? (
    <a className="btn-primary" href={url} target="_blank" rel="noopener noreferrer nofollow">
      {contactAction(url)}
      <span className="visually-hidden"> (새 창)</span>
    </a>
  ) : guest ? (
    <Link className="btn-primary" to={loginPath(pathname)}>
      {TEAMS_POST.loginComment}
    </Link>
  ) : (
    <button type="button" className="btn-primary" onClick={goToComment}>
      {TEAMS_POST.contactComment}
    </button>
  )

  return (
    <>
      <div className={s.act}>
        <div ref={areaRef}>
          {contact}
          {!open && !post.isMine && <Callout>{TEAMS_POST.over}</Callout>}
          {post.isMine && open && (
            <button type="button" className="btn-primary" aria-disabled={update.isPending || undefined} onClick={() => !update.isPending && setStatus('마감')}>
              {TEAMS_POST.close}
            </button>
          )}
          {post.isMine && !open && daysUntil(post.endDate, today) >= 0 && (
            <>
              <Callout>{TEAMS_POST.closed}</Callout>
              <button type="button" className="btn-secondary" aria-disabled={update.isPending || undefined} onClick={() => !update.isPending && setStatus('모집중')}>
                {TEAMS_POST.reopen}
              </button>
            </>
          )}
          {post.isMine && !open && daysUntil(post.endDate, today) < 0 && (
            <>
              <Callout>{TEAMS_POST.ended}</Callout>
              <Link className="btn-secondary" to={`/teams/${post.id}/edit`} state={{ from } satisfies FromList}>
                {TEAMS_POST.extend}
              </Link>
            </>
          )}
        </div>
        <button type="button" className="btn-plain" onClick={() => void copy()}>
          <Icon name="link" />
          {TEAMS_POST.copy}
        </button>
        <p className={s.said} role="status">
          {failed ? <ErrorText>{failed}</ErrorText> : said}
        </p>
      </div>
      {contact && (
        <ContactBar area={areaRef} said={said}>
          {contact}
        </ContactBar>
      )}
    </>
  )
}

function Callout({ children }: { children: string }) {
  return (
    <p className={s.callout} role="status">
      <Icon name="info" />
      {children}
    </p>
  )
}

/** 폰 아래 고정 줄: 본문의 연락 버튼 · 댓글 쓰는 칸 · 꼬리말이 모두 화면 밖일 때만 (같은 버튼이 둘 보이거나 글을 가리지 않게) */
function ContactBar({ area, said, children }: { area: React.RefObject<HTMLElement | null>; said: string; children: React.ReactNode }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const els = [area.current, document.getElementById('comment-write'), document.querySelector('footer')].filter((e): e is HTMLElement => e !== null)
    if (typeof IntersectionObserver === 'undefined') return
    const seen = new Map<Element, boolean>()
    const io = new IntersectionObserver(
      (list) => {
        for (const e of list) seen.set(e.target, e.isIntersecting)
        setOn(![...seen.values()].some(Boolean))
      },
      // 고정 줄 높이만큼 아래를 빼고 본다: 본문 버튼이 고정 줄 자리까지 올라오면 바뀐다
      { rootMargin: '0px 0px -84px 0px' },
    )
    for (const el of els) io.observe(el)
    return () => io.disconnect()
  }, [area])
  if (!on) return null
  return (
    <div className={s.dock}>
      {said && <p role="status">{said}</p>}
      {children}
    </div>
  )
}
