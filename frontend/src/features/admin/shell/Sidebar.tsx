import { useEffect, useId, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useAdminAuth, useAdminMe, useMyName } from '../auth/authContext'
import { ROLE_LABEL } from '../data/common/types'
import { isGroup, visibleMenu, type MenuLink } from './menu'
import { SampleData } from './SampleData'
import s from './shell.module.css'

/** 관리자 화면이 맞춰진 폭(1024) 미만: 메뉴를 위 띠의 버튼 뒤로 접는다 (shell.module.css 와 같은 값) */
const ADMIN_NARROW_QUERY = '(max-width: 1023px)'

/** 메뉴가 화면을 덮는 동안: 뒤의 본문은 누르거나 스크롤할 수 없고, Esc 로 닫힌다 */
function useCover(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const main = document.getElementById('admin-main')
    const root = document.documentElement
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    main?.setAttribute('inert', '')
    root.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      main?.removeAttribute('inert')
      root.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
}

function MenuLinks({ items }: { items: readonly MenuLink[] }) {
  return (
    <ul>
      {items.map((m) => (
        <li key={m.to}>
          <NavLink to={m.to} end={m.end} className={s.link}>
            {m.label}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

/**
 * 관리자 메뉴 (P-ACM-02, F-ACM-003 · 004).
 * 위: 로고 · '관리자' / 가운데: 묶음별 메뉴 (지금 메뉴는 흰 면) / 아래: 이름과 관리 유형 · 홈페이지 · 로그아웃.
 * 1024 미만에서는 위 띠의 메뉴 버튼으로 연다 (주소가 바뀌면 저절로 닫힌다).
 */
export function Sidebar() {
  const me = useAdminMe()
  const name = useMyName()
  const auth = useAdminAuth()
  const { key } = useLocation()
  const narrow = useMediaQuery(ADMIN_NARROW_QUERY)
  // 메뉴를 연 때의 주소를 기억해서, 주소가 바뀌면 저절로 닫힌다
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = narrow && openAt === key
  const [leaving, setLeaving] = useState(false)
  const panelId = useId()
  const [close] = useState(() => () => setOpenAt(null))
  useCover(open, close)

  const logout = async () => {
    setLeaving(true)
    try {
      // 공개 사이트와 함께 로그아웃하고 홈으로 (F-COM-001 동작 6)
      await auth.logout()
    } finally {
      setLeaving(false)
    }
  }

  return (
    <div className={s.sideCol}>
      <aside className={s.sidebar} aria-label="관리자 메뉴와 계정">
        <div className={s.top}>
          <Link to="/admin" className={s.brand}>
            <img src={`${import.meta.env.BASE_URL}brand/gdg-dgu-logo.png`} alt="" width={280} height={137} />
            관리자
          </Link>
          {narrow && (
            <button type="button" className={s.menuBtn} aria-label={open ? '메뉴 닫기' : '메뉴 열기'} aria-expanded={open} aria-controls={panelId} onClick={() => setOpenAt(open ? null : key)}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 8h16M4 16h16'} />
              </svg>
            </button>
          )}
        </div>

        <div id={panelId} className={s.panel} hidden={narrow && !open}>
          <nav className={s.nav} aria-label="관리자 메뉴">
            {visibleMenu(me.role).map((m) =>
              isGroup(m) ? (
                <section key={m.label} aria-label={m.label}>
                  <p className={s.group} aria-hidden="true">
                    {m.label}
                  </p>
                  <MenuLinks items={m.children} />
                </section>
              ) : (
                <MenuLinks key={m.to} items={[m]} />
              ),
            )}
          </nav>

          <div className={s.foot}>
            {/* F-ACM-003 1) 이름과 관리 유형 */}
            <p className={s.name}>
              {name}
              <span>{ROLE_LABEL[me.role]}</span>
            </p>
            <div className={s.footLinks}>
              {/* F-ACM-004 2) 로그인 상태를 유지한 채 홈으로 */}
              <Link to="/">홈페이지</Link>
              <button type="button" disabled={leaving} onClick={() => void logout()}>
                로그아웃
              </button>
            </div>
          </div>
          <SampleData />
        </div>
      </aside>
    </div>
  )
}
