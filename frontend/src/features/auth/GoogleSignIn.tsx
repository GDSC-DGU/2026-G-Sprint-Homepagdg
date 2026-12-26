import { useEffect, useRef, useState } from 'react'
import { LOGIN_GOOGLE } from '@/content/login'
import { ErrorText } from '@/features/form/fields'
import { BUTTON_GIVE_UP_MS, BUTTON_SLOW_MS, GOOGLE_CLIENT_ID, loadGoogleIdentity, waitForButtonFrame } from './googleIdentity'
import s from './login.module.css'

/** Google 이 그려 주는 버튼의 가장 큰 폭 (이보다 크게 달라고 하면 무시한다) */
const MAX_WIDTH = 400

/** Vercel PR 미리보기 주소. Google 클라이언트의 승인된 원본에 없어 로그인 버튼이 나오지 않는다 */
const isPreviewHost = () => window.location.hostname.endsWith('.vercel.app')

/** 승인된 원본이 아니면 버튼이 영영 안 나온다: 개발 · 미리보기에서는 오래 기다리지 않고 이유를 알린다 */
const giveUpAfter = () => (import.meta.env.DEV || isPreviewHost() ? BUTTON_SLOW_MS : BUTTON_GIVE_UP_MS)

/**
 * Google 이 그려 주는 로그인 버튼 (직접 그린 버튼으로 바꿀 수 없다: ID 토큰은 이 버튼으로만 받는다).
 * 클라이언트 ID 가 없거나, 스크립트를 못 받거나, 버튼이 끝내 안 나오면 이유를 한 줄로 알리고 '다시 불러오기'를 보인다
 * (새로 고침하지 않아도 되게: 초대 화면은 새로 고침하면 초대 토큰이 사라진다).
 * 초대 화면은 버튼 글자(continue_with: 'Google 계정으로 계속하기')와 로그인하는 동안의 문구를 바꿔 쓴다.
 */
export function GoogleSignIn({ onCredential, busy, text = 'signin_with', busyText = LOGIN_GOOGLE.busy }: { onCredential: (credential: string) => void; busy: boolean; text?: 'signin_with' | 'continue_with'; busyText?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const callback = useRef(onCredential)
  useEffect(() => {
    callback.current = onCredential
  }, [onCredential])
  const [state, setState] = useState<'loading' | 'slow' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return
    let alive = true
    const slow = window.setTimeout(() => setState((now) => (now === 'loading' ? 'slow' : now)), BUTTON_SLOW_MS)
    // 스크립트가 끝내 안 오는 것까지 통틀어 포기하는 시각
    const giveUp = window.setTimeout(() => setState((now) => (now === 'ready' ? now : 'failed')), giveUpAfter())
    loadGoogleIdentity()
      .then((id) => {
        const el = slot.current
        if (!alive || !el) return
        id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => callback.current(r.credential), ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true, context: 'signin', itp_support: true })
        el.replaceChildren()
        // 소수점을 버린다: 자리보다 조금이라도 넓으면 오른쪽 테두리가 잘린다
        const width = Math.floor(Math.min(MAX_WIDTH, el.parentElement?.getBoundingClientRect().width || MAX_WIDTH))
        id.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', text, shape: 'pill', logo_alignment: 'center', width, locale: 'ko' })
        // 진짜 버튼(iframe)이 나오면 보이고, 끝내 안 나오면 안내로 바꾼다 (임시 버튼은 CSP 때문에 크게 그려져서 숨김)
        return waitForButtonFrame(el, giveUpAfter()).then((shown) => {
          if (alive) setState(shown ? 'ready' : 'failed')
        })
      })
      .catch(() => {
        if (alive) setState('failed')
      })
    return () => {
      alive = false
      window.clearTimeout(slow)
      window.clearTimeout(giveUp)
    }
  }, [text, attempt])

  const retry = () => {
    setState('loading')
    setAttempt((n) => n + 1)
    // 누른 버튼이 사라지므로 초점을 이 자리에 남긴다
    box.current?.focus({ preventScroll: true })
  }

  if (!GOOGLE_CLIENT_ID)
    return (
      <div className={s.problem} role="alert">
        <ErrorText>{LOGIN_GOOGLE.noClient}</ErrorText>
        {import.meta.env.DEV && <p>개발: .env.local 에 VITE_GOOGLE_CLIENT_ID 를 적어 주세요.</p>}
      </div>
    )
  const waiting = busy ? busyText : state === 'loading' ? LOGIN_GOOGLE.loading : state === 'slow' ? LOGIN_GOOGLE.slow : null
  return (
    <div ref={box} className={s.google} tabIndex={-1}>
      {/* 나오기 전(투명한 동안)에는 누르거나 Tab 으로 닿지 않게 inert */}
      <div ref={slot} className={s.googleSlot} data-state={state} inert={state !== 'ready'} aria-busy={busy || undefined} />
      {waiting && <p role="status">{waiting}</p>}
      {state === 'failed' && (
        <>
          <div className={s.problem} role="alert">
            <ErrorText>{isPreviewHost() ? LOGIN_GOOGLE.preview : LOGIN_GOOGLE.failed.map((line) => <span key={line}>{line} </span>)}</ErrorText>
            {import.meta.env.DEV && <p>개발: Google 클라이언트의 승인된 JavaScript 원본에 http://localhost 와 http://localhost:5173 이 둘 다 있어야 합니다.</p>}
          </div>
          {!isPreviewHost() && (
            <button type="button" className="btn-secondary btn-sm" onClick={retry}>
              {LOGIN_GOOGLE.retry}
            </button>
          )}
        </>
      )}
    </div>
  )
}
