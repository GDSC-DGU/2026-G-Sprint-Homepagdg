import { useEffect } from 'react'
import { SESSION_NOTICE } from '@/content/session'
import s from './authNotice.module.css'

export interface Notice {
  id: number
  text: string
  /** 둘째 줄 */
  detail?: string
  /** true 면 [닫기]를 누를 때까지 둔다 */
  sticky?: boolean
}

const AUTO_HIDE_MS = 6000

/**
 * 화면 아래 가운데 검정 알림 (로그아웃 5분 전 예고 · 다시 로그인함 · 운영진만 볼 수 있는 페이지).
 * role="status" 라 읽기 프로그램이 하던 일을 끊지 않고 읽는다. 공개 사이트 · 관리자 화면 모두 위에 뜬다.
 */
export function AuthNotice({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  useEffect(() => {
    if (!notice || notice.sticky) return
    const id = window.setTimeout(onClose, AUTO_HIDE_MS)
    return () => window.clearTimeout(id)
  }, [notice, onClose])

  return (
    <div className={s.dock} role="status" aria-live="polite">
      {notice && (
        <div key={notice.id} className={s.notice}>
          <p>
            <b>{notice.text}</b>
            {notice.detail && <span> {notice.detail}</span>}
          </p>
          <button type="button" onClick={onClose}>
            {SESSION_NOTICE.close}
          </button>
        </div>
      )}
    </div>
  )
}
