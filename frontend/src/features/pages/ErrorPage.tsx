import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Link, useRouteError } from 'react-router-dom'
import { CHAPTER } from '@/content'
import { PAGE_ERROR } from '@/content/errors'
import { Notice } from '@/features/common/Notice'
import { BrandLink } from '@/features/layout/BrandLink'
import { usePageTitle } from '@/hooks/usePageTitle'
import s from './errors.module.css'

function onConnection(change: () => void) {
  window.addEventListener('online', change)
  window.addEventListener('offline', change)
  return () => {
    window.removeEventListener('online', change)
    window.removeEventListener('offline', change)
  }
}

/**
 * 화면을 그리거나 페이지 파일을 받다가 오류가 났을 때. AppLayout 대신 그려지므로 머리말 · 꼬리말이 없다.
 * 그래서 혼자서도 읽히게 로고(홈) · 본문(main) · 연락처를 직접 둔다. 관리자 화면(/admin)의 오류도 여기로 온다.
 * 인터넷이 끊겨 못 받은 것이면 그렇게 알리고, 연결되면 스스로 다시 연다.
 */
export function ErrorPage() {
  const error = useRouteError()
  const online = useSyncExternalStore(onConnection, () => navigator.onLine)
  const wasOffline = useRef(!online)
  const title = useRef<HTMLHeadingElement>(null)
  usePageTitle('오류')

  useEffect(() => {
    if (import.meta.env.DEV) console.error(error)
  }, [error])
  // 누른 링크가 사라졌으므로 초점을 제목으로 옮겨 바로 읽히게 한다
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    if (online && wasOffline.current) window.location.reload()
  }, [online])

  const text = online ? PAGE_ERROR : PAGE_ERROR.offline
  return (
    <>
      <header className={`container ${s.top}`}>
        <BrandLink />
      </header>
      <main id="main" className={s.error}>
        <Notice
          titleRef={title}
          title={text.title}
          lead={text.lead}
          actions={
            online && (
              <>
                <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
                  {PAGE_ERROR.reload}
                </button>
                <Link className="btn-plain" to="/">
                  {PAGE_ERROR.home}
                </Link>
              </>
            )
          }
        >
          {online && (
            <p className={s.mail}>
              <a className="link-text" href={`mailto:${CHAPTER.email}`}>
                {CHAPTER.email}
              </a>
            </p>
          )}
        </Notice>
      </main>
    </>
  )
}
