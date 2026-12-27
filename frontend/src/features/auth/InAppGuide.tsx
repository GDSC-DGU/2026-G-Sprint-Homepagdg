import { useState } from 'react'
import { LOGIN_IN_APP } from '@/content/login'
import { openOutsideHref } from '@/lib/inApp'
import s from './login.module.css'

/**
 * 외부 브라우저 안내 (P-COM-011). 앱 안 브라우저에서는 Google 이 로그인을 막는다.
 * 카카오톡과 안드로이드는 기본 브라우저로 여는 버튼을 주고, 여는 방법이 없는 앱(아이폰 인스타그램 등)은 주소 복사가 주 버튼이 된다.
 * 초대 화면은 # 뒤의 초대 토큰까지 넘겨야 해서 url 을 직접 준다. 안드로이드의 intent 주소는 # 뒤를 떼므로 그때는 주소 복사로 바꾼다.
 */
export function InAppGuide({ url = window.location.href, lastStep }: { url?: string; lastStep?: string }) {
  const [note, setNote] = useState<'opened' | 'copied' | 'copyFailed' | null>(null)
  const outside = openOutsideHref(navigator.userAgent, url)
  const href = outside?.startsWith('intent:') && url.includes('#') ? null : outside
  const steps = LOGIN_IN_APP.steps.items.map((step, i, all) => (lastStep && i === all.length - 1 ? lastStep : step))
  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => setNote('copied'),
      () => setNote('copyFailed'),
    )
  return (
    <>
      <div className={s.actions}>
        {href && (
          <a className="btn-primary" href={href} onClick={() => setNote('opened')}>
            {LOGIN_IN_APP.open}
          </a>
        )}
        <button type="button" className={href ? 'btn-secondary' : 'btn-primary'} onClick={() => void copy()}>
          {note === 'copied' && (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
              <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {note === 'copied' ? LOGIN_IN_APP.copied : LOGIN_IN_APP.copy}
        </button>
      </div>
      <p className={s.note} role="status">
        {note === 'opened' && LOGIN_IN_APP.opened}
        {note === 'copyFailed' && LOGIN_IN_APP.copyFailed}
        {note === 'copied' && <span className="visually-hidden">{LOGIN_IN_APP.copied}</span>}
      </p>
      {note === 'copyFailed' && <p className={s.url}>{url}</p>}
      <section className={s.aside}>
        <h2>{href ? LOGIN_IN_APP.steps.title : LOGIN_IN_APP.steps.titleCopy}</h2>
        <ol className={s.steps}>
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
    </>
  )
}
