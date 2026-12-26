import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { DEV_SWITCH } from '@/config/site'
import { CHAPTER } from '@/content'
import { INVITE, INVITE_EXAMPLE, INVITE_IN_APP, INVITE_MAIL_HELP, INVITE_STATES } from '@/content/invite'
import { LOGIN_GOOGLE, LOGIN_IN_APP, LOGIN_STATES } from '@/content/login'
import { TEMPORARY_ERROR } from '@/content/session'
import { Notice } from '@/features/common/Notice'
import { ErrorText } from '@/features/form/fields'
import { fill } from '@/features/home/homeData'
import { DevSwitch } from '@/features/pages/recruits/DevSwitch'
import { usePageTitle } from '@/hooks/usePageTitle'
import { isInAppBrowser } from '@/lib/inApp'
import { AuthError, EXAMPLE_INVITEE } from './authApi'
import { useAuth } from './authContext'
import { loadGoogleIdentity } from './googleIdentity'
import { GoogleSignIn } from './GoogleSignIn'
import { InAppGuide } from './InAppGuide'
import { emailOfIdToken, INVITE_PREVIEWS, inviteTokenOf, inviteUrl, inviteView, readInvitePreview, type InvitePreview } from './invite'
import type { Invitee } from './types'
import s from './login.module.css'

const MAIL = CHAPTER.email
const codeOf = (e: unknown): string => (e instanceof AuthError ? e.code : 'UNKNOWN')

/**
 * 초대 링크로 Google 계정 연결 (P-COM-006 · 007, F-AUTH-003, 2026-12-23 새 디자인).
 * 초대 메일의 /invite#invitationToken=… 로 들어온다: 링크 확인(API-AUTH-004) → 이름과 가려진 학번 → Google 계정 고르기 → 연결하고 로그인(API-AUTH-005).
 * - 토큰은 이 화면의 메모리에만 둔다. 읽자마자 주소창에서 지우고, 저장소나 콘솔에 남기지 않는다. 그래서 새로 고침하면 메일의 링크를 다시 눌러야 한다
 * - 앱 안 브라우저에서는 지우지 않는다: 앱의 '다른 브라우저로 열기'가 주소창의 주소를 그대로 쓴다
 * - 개발 화면(DEV_SWITCH)에서는 왼쪽 아래 '개발' 상자로 상황을 바꿔 본다 (?preview=). 예시 로그인에서는 /invite#invitationToken=example
 */
export function InvitePage() {
  usePageTitle(INVITE.pageTitle)
  const navigate = useNavigate()
  const { hash, search } = useLocation()
  const [params] = useSearchParams()
  const inApp = useMemo(() => isInAppBrowser(navigator.userAgent), [])
  const preview = readInvitePreview(params.get('preview'), DEV_SWITCH)

  const found = inviteTokenOf(hash)
  const [token, setToken] = useState(found)
  // 이 화면을 연 채로 다른 초대 링크를 누르면 새 토큰으로 처음부터
  if (found !== null && found !== token) setToken(found)
  useEffect(() => {
    if (found !== null && !inApp) void navigate({ pathname: '/invite', search, hash: '' }, { replace: true, preventScrollReset: true })
  }, [found, inApp, navigate, search])

  return (
    <>
      <Invite key={preview ?? token ?? ''} token={preview ? null : token} inApp={inApp} preview={preview} />
      {DEV_SWITCH && <DevSwitch value={preview ?? ''} options={[{ value: '', label: '실제 상태' }, ...INVITE_PREVIEWS.map((v) => ({ value: v.id, label: v.label }))]} />}
    </>
  )
}

function Invite({ token, inApp, preview }: { token: string | null; inApp: boolean; preview: InvitePreview | null }) {
  const { status, mode, verifyInvitation, acceptInvitation } = useAuth()
  const [invitee, setInvitee] = useState<Invitee | null>(null)
  const [checkCode, setCheckCode] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [linkCode, setLinkCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ name: string; email: string | null } | null>(null)

  useEffect(() => {
    if (!token || inApp) return
    let alive = true
    verifyInvitation(token).then(
      (found) => alive && setInvitee(found),
      (e: unknown) => alive && setCheckCode(codeOf(e)),
    )
    return () => {
      alive = false
    }
  }, [token, inApp, attempt, verifyInvitation])

  // 초대 링크를 확인하는 동안 Google 스크립트를 미리 받는다 (처음 온 사람은 버튼이 늦게 나온다). 실패하면 버튼 자리에서 다시 받는다
  useEffect(() => {
    if (token && !inApp && mode === 'google') loadGoogleIdentity().catch(() => {})
  }, [token, inApp, mode])

  const view = preview === 'used' ? 'ready' : (preview ?? inviteView({ token, inApp, checked: invitee !== null, checkCode, linkCode, done: done !== null }))

  // 상황이 바뀌면 바뀐 제목부터 읽게 초점을 옮긴다
  const titleRef = useRef<HTMLHeadingElement>(null)
  const shown = useRef(view)
  useEffect(() => {
    if (shown.current === view) return
    shown.current = view
    titleRef.current?.focus({ preventScroll: true })
  }, [view])

  const connect = async (idToken: string) => {
    if (busy || !token) return
    setBusy(true)
    setLinkCode(null)
    try {
      const session = await acceptInvitation(token, idToken)
      setDone({ name: session.user.name, email: emailOfIdToken(idToken) })
    } catch (e) {
      setLinkCode(codeOf(e))
    } finally {
      setBusy(false)
    }
  }
  const retry = () => {
    setCheckCode(null)
    setAttempt((n) => n + 1)
  }

  if (view === 'missing') {
    // 연결을 마치고 새로 고침했으면 이미 로그인한 상태다: 홈으로
    if (!preview && status === 'member') return <Navigate to="/" replace />
    if (!preview && status === 'loading') return null
    const { title, lead, login, home } = INVITE_STATES.missing
    return (
      <Notice
        titleRef={titleRef}
        title={title}
        lead={lead}
        actions={
          <>
            <Link className="btn-primary" to="/login">
              {login}
            </Link>
            <Link className="btn-plain" to="/">
              {home}
            </Link>
          </>
        }
      />
    )
  }

  if (view === 'checking') return <Notice titleRef={titleRef} {...INVITE_STATES.checking} actions={null} />

  if (view === 'failed') {
    const { title, lead, retry: label } = INVITE_STATES.failed
    return (
      <Notice
        titleRef={titleRef}
        title={title}
        lead={lead}
        actions={
          <button type="button" className="btn-primary" onClick={retry}>
            {label}
          </button>
        }
      />
    )
  }

  if (view === 'unavailable') {
    const { title, lead, mail, subject, draft, login } = INVITE_STATES.unavailable
    return (
      <Notice
        titleRef={titleRef}
        title={title}
        lead={lead}
        actions={
          <>
            <a className="btn-primary" href={`mailto:${MAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(draft)}`}>
              {mail}
            </a>
            <Link className="btn-plain" to="/login">
              {login}
            </Link>
          </>
        }
      >
        <MailHelp />
      </Notice>
    )
  }

  if (view === 'inactive') {
    const { title, lead, mail } = LOGIN_STATES.inactive
    return (
      <Notice
        titleRef={titleRef}
        title={title}
        lead={lead}
        actions={
          <a className="btn-primary" href={`mailto:${MAIL}`}>
            {mail}
          </a>
        }
      >
        <MailHelp />
      </Notice>
    )
  }

  if (view === 'done') {
    const { title, lead, home, teams, account } = INVITE_STATES.done
    const { name, email } = done ?? { name: EXAMPLE_INVITEE.name, email: 'member01@gmail.example.com' }
    return (
      <Notice
        titleRef={titleRef}
        title={title.map((line) => fill(line, { name }))}
        lead={lead}
        actions={
          <>
            <Link className="btn-primary" to="/">
              {home}
            </Link>
            <Link className="btn-plain" to="/teams">
              {teams}
            </Link>
          </>
        }
      >
        {email && (
          <p className={s.below}>
            {account} <b>{email}</b>
          </p>
        )}
      </Notice>
    )
  }

  if (view === 'inApp') {
    return (
      <div className="container">
        <div className={s.page}>
          <Title lines={INVITE_IN_APP.title} titleRef={titleRef} />
          <Lead lines={LOGIN_IN_APP.lead} />
          <InAppGuide url={token ? inviteUrl(window.location.origin, token) : undefined} lastStep={INVITE_IN_APP.lastStep} />
        </div>
      </div>
    )
  }

  const who = invitee ?? EXAMPLE_INVITEE
  const used = preview === 'used' || linkCode === 'GOOGLE_ACCOUNT_ALREADY_LINKED'
  const problem: readonly string[] = used ? INVITE.used.text : linkCode === 'INVALID_GOOGLE_TOKEN' ? [LOGIN_GOOGLE.rejected] : linkCode ? [TEMPORARY_ERROR] : []
  return (
    <div className="container">
      <div className={s.page}>
        <Title lines={INVITE.title} titleRef={titleRef} />
        <Lead lines={INVITE.lead} />
        <dl className={s.who}>
          <div>
            <dt>{INVITE.who.name}</dt>
            <dd>{who.name}</dd>
          </div>
          <div>
            <dt>{INVITE.who.studentId}</dt>
            <dd className="num">{who.maskedStudentId}</dd>
          </div>
        </dl>
        {problem.length > 0 && (
          <div className={s.problem} role="alert">
            <ErrorText>
              {problem.map((line) => (
                <span key={line}>{line} </span>
              ))}
            </ErrorText>
            {used && (
              <p className={s.askUsed}>
                {INVITE.used.ask[0]} <a href={`mailto:${MAIL}`}>{MAIL}</a> {INVITE.used.ask[1]}
              </p>
            )}
          </div>
        )}
        {mode === 'google' ? (
          <GoogleSignIn text="continue_with" busy={busy} busyText={INVITE.busy} onCredential={(credential) => void connect(credential)} />
        ) : (
          <div className={s.actions}>
            <button type="button" className={s.account} aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void connect('')}>
              <b>{INVITE_EXAMPLE.button}</b>
              <span>{who.name}</span>
            </button>
            <p className={s.note}>{INVITE_EXAMPLE.note}</p>
          </div>
        )}
        <p className={s.note}>
          {INVITE.any}
          <span>
            {INVITE.privacy.before}{' '}
            <Link className="link-text" to="/privacy">
              {INVITE.privacy.link}
            </Link>
            {INVITE.privacy.after}
          </span>
        </p>
        <section className={s.aside}>
          <h2>{INVITE.wrong.title}</h2>
          <p>{INVITE.wrong.body}</p>
          <a href={`mailto:${MAIL}`}>{MAIL}</a>
        </section>
      </div>
    </div>
  )
}

function Title({ lines, titleRef }: { lines: readonly string[]; titleRef: React.Ref<HTMLHeadingElement> }) {
  return (
    <h1 ref={titleRef} tabIndex={-1}>
      {lines.map((line) => (
        <span key={line}>{line} </span>
      ))}
    </h1>
  )
}

function Lead({ lines }: { lines: readonly string[] }) {
  return (
    <p className={s.lead}>
      {lines.map((line) => (
        <span key={line}>{line} </span>
      ))}
    </p>
  )
}

/** 이메일 버튼 아래: 메일 앱이 없는 기기에서도 주소를 볼 수 있게 */
function MailHelp() {
  return (
    <p className={s.below}>
      {INVITE_MAIL_HELP[0]}{' '}
      <span>
        <a href={`mailto:${MAIL}`}>{MAIL}</a> {INVITE_MAIL_HELP[1]}
      </span>
    </p>
  )
}
