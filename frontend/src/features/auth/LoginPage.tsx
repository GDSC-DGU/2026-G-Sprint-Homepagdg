import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { DEV_SWITCH } from '@/config/site'
import { CHAPTER } from '@/content'
import { LOGIN, LOGIN_EXAMPLE, LOGIN_GOOGLE, LOGIN_IN_APP, LOGIN_STATES } from '@/content/login'
import { TEMPORARY_ERROR } from '@/content/session'
import { ErrorText } from '@/features/form/fields'
import { DevSwitch } from '@/features/pages/recruits/DevSwitch'
import { usePageTitle } from '@/hooks/usePageTitle'
import { isInAppBrowser } from '@/lib/inApp'
import { AuthError } from './authApi'
import { useAuth } from './authContext'
import { GoogleSignIn } from './GoogleSignIn'
import { InAppGuide } from './InAppGuide'
import { loginView, LOGIN_VIEWS, readLoginView, safeNextPath } from './session'
import s from './login.module.css'

const MAIL = CHAPTER.email

/** 실패한 이유를 한 줄로. 제목이 바뀌는 두 경우(연결 안 됨 · 비활성화)는 여기서 다루지 않는다 */
function problemOf(e: unknown): string {
  if (!(e instanceof AuthError)) return TEMPORARY_ERROR
  if (e.code === 'INVALID_GOOGLE_TOKEN') return LOGIN_GOOGLE.rejected
  return e.message
}

/**
 * 로그인 (P-COM-010, F-AUTH-001, 2026-12-23 새 디자인). 회원 · 운영진 모두 여기서 Google 로 로그인한다. 한 단(440), 모두 가운데.
 * 상황에 따라 제목과 안내가 바뀐다 (session.ts loginView): 로그인 · 1시간이 지남 · 연결되지 않은 계정 · 비활성화된 계정 · 새 탭에서 로그인 마침 · 앱 안 브라우저.
 * - ?next=/teams/write : 로그인 뒤 보던 페이지로 돌아간다 (사이트 안 주소만)
 * - ?reason=expired : 1시간이 끝나 들어왔다는 안내
 * - ?done=tab : 작성 중이던 탭이 연 새 탭. 로그인하면 '이 탭을 닫고 돌아가 주세요' (원래 탭도 같이 로그인된다)
 * - 로그인 방식이 example(VITE_AUTH, 없으면 VITE_DATA_SOURCE 를 따름)이면 Google 대신 예시 계정 버튼
 * - 개발 화면(DEV_SWITCH)에서는 왼쪽 아래 '개발' 상자로 상황을 바꿔 본다 (?preview=)
 */
export function LoginPage() {
  usePageTitle(LOGIN.title[0])
  const auth = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNextPath(params.get('next'))
  const fromTab = params.get('done') === 'tab'
  const inApp = useMemo(() => isInAppBrowser(navigator.userAgent), [])
  const [failed, setFailed] = useState<unknown>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const preview = readLoginView(params.get('preview'), DEV_SWITCH)

  // 이미 로그인한 상태로 오면 보던 페이지로
  useEffect(() => {
    if (auth.status === 'member' && !fromTab && !preview) navigate(next, { replace: true })
  }, [auth.status, fromTab, preview, navigate, next])

  const code = failed instanceof AuthError ? failed.code : null
  const view = preview ?? loginView({ code, done: fromTab && auth.status === 'member', inApp, expired: params.get('reason') === 'expired' && !fromTab })
  const problem = failed !== null && view !== 'notLinked' && view !== 'inactive' ? problemOf(failed) : null

  // 로그인하려다 상황이 바뀌면(연결 안 됨 · 비활성화 · 마침) 바뀐 제목부터 읽게 초점을 옮긴다
  const titleRef = useRef<HTMLHeadingElement>(null)
  const shown = useRef(view)
  useEffect(() => {
    if (shown.current === view) return
    shown.current = view
    titleRef.current?.focus({ preventScroll: true })
  }, [view])

  const run = async (key: string, login: () => Promise<unknown>) => {
    setBusy(key)
    setFailed(null)
    try {
      await login()
    } catch (e) {
      setFailed(e)
    } finally {
      setBusy(null)
    }
  }

  const { title, lead } = view === 'signin' ? LOGIN : view === 'inApp' ? LOGIN_IN_APP : LOGIN_STATES[view]
  return (
    <div className="container">
      <div className={s.page}>
        <h1 ref={titleRef} tabIndex={-1}>
          {title.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </h1>
        <p className={s.lead}>
          {lead.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </p>

        {view === 'inApp' && <InAppGuide />}

        {(view === 'signin' || view === 'expired' || view === 'notLinked') && (
          <>
            {problem && (
              <div className={s.problem} role="alert">
                <ErrorText>{problem}</ErrorText>
              </div>
            )}
            {auth.mode === 'google' ? (
              <GoogleSignIn busy={busy === 'google'} onCredential={(credential) => void run('google', () => auth.loginWithGoogle(credential))} />
            ) : (
              <div className={s.actions}>
                {auth.examples.map((m) => (
                  <button key={m.userId} type="button" className={s.account} aria-disabled={busy !== null || undefined} aria-busy={busy === m.userId || undefined} onClick={() => busy === null && void run(m.userId, () => auth.loginAsExample(m.userId))}>
                    <b>{m.button}</b>
                    <span>{m.note}</span>
                  </button>
                ))}
                <p className={s.note}>{LOGIN_EXAMPLE.note}</p>
              </div>
            )}
          </>
        )}

        {view === 'notLinked' && <Ask text={LOGIN_STATES.notLinked.ask} />}
        {view === 'inactive' && (
          <>
            <div className={s.actions}>
              <a className="btn-primary" href={`mailto:${MAIL}`}>
                {LOGIN_STATES.inactive.mail}
              </a>
              <button type="button" className="btn-plain" onClick={() => setFailed(null)}>
                {LOGIN_STATES.inactive.other}
              </button>
            </div>
            <Ask text={LOGIN_STATES.inactive.ask} />
          </>
        )}

        {(view === 'signin' || view === 'expired') && (
          <>
            <p className={s.note}>
              {LOGIN.keep}
              <span>
                {LOGIN.privacy.before}{' '}
                <Link className="link-text" to="/privacy">
                  {LOGIN.privacy.link}
                </Link>
                {LOGIN.privacy.after}
              </span>
            </p>
            <Aside {...LOGIN.first} />
            <Aside {...LOGIN.apply} to="/recruits" />
          </>
        )}
      </div>
      {DEV_SWITCH && <DevSwitch value={preview ?? ''} options={[{ value: '', label: '실제 상태' }, ...LOGIN_VIEWS.map((v) => ({ value: v.id, label: v.label }))]} />}
    </div>
  )
}

/** 문의할 곳: 주소를 글자로 보여 준다 (메일 앱이 없는 기기에서도 복사할 수 있게) */
function Ask({ text }: { text: string }) {
  return (
    <p className={s.ask}>
      {text}
      <a href={`mailto:${MAIL}`}>{MAIL}</a>
    </p>
  )
}

function Aside({ title, body, link, to }: { title: string; body: readonly string[]; link?: string; to?: string }) {
  return (
    <section className={s.aside}>
      <h2>{title}</h2>
      <p>
        {body.map((line) => (
          <span key={line}>{line} </span>
        ))}
      </p>
      {link && to && <Link to={to}>{link}</Link>}
    </section>
  )
}
