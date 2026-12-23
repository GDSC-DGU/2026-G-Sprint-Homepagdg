import { useRef } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { SITE_MENU } from '@/config/menu'
import { useAuth } from '@/features/auth/authContext'
import { loginPath } from '@/features/auth/session'
import { useHerePath } from '@/hooks/useHerePath'
import { BrandLink } from './BrandLink'
import { useModalDialog } from './useModalDialog'
import layout from './layout.module.css'
import s from './sitemap.module.css'

interface Props {
  open: boolean
  onClose: () => void
  /** 메뉴를 닫고 검색 창을 연다 */
  onSearch: () => void
}

/**
 * 폰 메뉴 (767 이하, 2026-12-23 새 디자인): 흰 화면 가득 큰 글씨 목록. 위 줄은 머리말과 같은 자리(로고 · 검색 · 닫기).
 * <dialog> showModal 이라 초점이 안에만 돌고 Esc 로 닫힌다.
 */
export function SitemapMenu({ open, onClose, onSearch }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const { ref, restoreFocus } = useModalDialog(open, closeRef)
  const close = () => ref.current?.close()

  return (
    <dialog
      ref={ref}
      className={s.sitemap}
      aria-label="메뉴"
      onClose={() => {
        onClose()
        restoreFocus()
      }}
    >
      <div className={`container ${layout.bar}`}>
        <BrandLink onClick={close} />
        <button type="button" className={layout.iconBtn} onClick={onSearch}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L21 21" />
          </svg>
          <span className="visually-hidden">검색 열기</span>
        </button>
        <button ref={closeRef} type="button" className={layout.iconBtn} onClick={close}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
          <span className="visually-hidden">메뉴 닫기</span>
        </button>
      </div>
      <nav className={`container ${s.body}`} aria-label="주 메뉴">
        <ul className={s.list}>
          <li>
            <Link className={s.row} to="/" onClick={close}>
              홈
            </Link>
          </li>
          {SITE_MENU.map((m) => (
            <li key={m.id}>
              <NavLink className={s.row} to={m.to} onClick={close}>
                {m.label}
              </NavLink>
            </li>
          ))}
          <LoginRow onDone={close} />
        </ul>
        <AccountRows onDone={close} />
      </nav>
    </dialog>
  )
}

/** 로그인 전: 목록 맨 아래 [로그인] (F-COM-001: 폰은 메뉴 버튼으로 펼친 곳에서 로그인 · 로그아웃) */
function LoginRow({ onDone }: { onDone: () => void }) {
  const auth = useAuth()
  const here = useHerePath()
  if (auth.status === 'loading' || auth.user) return null
  const expired = auth.status === 'expired'
  return (
    <li>
      {expired ? (
        <Link className={s.row} to={loginPath('/', { done: 'tab' })} target="_blank" rel="noopener" onClick={onDone}>
          다시 로그인<span className="visually-hidden"> (새 탭)</span>
        </Link>
      ) : (
        <Link className={s.row} to={loginPath(here)} onClick={onDone}>
          로그인
        </Link>
      )}
    </li>
  )
}

/** 로그인 뒤: 이름 · (운영진이면 [관리자 페이지]) · [로그아웃] */
function AccountRows({ onDone }: { onDone: () => void }) {
  const auth = useAuth()
  if (auth.status === 'loading' || auth.status === 'expired' || !auth.user) return null
  return (
    <div className={s.account}>
      <p className={s.accountName}>
        <span className="visually-hidden">로그인한 사람 </span>
        {auth.user.name}
        <span className={s.accountRole}>{auth.isAdmin ? '운영진' : '일반 회원'}</span>
      </p>
      {auth.isAdmin && (
        <Link className={s.accountRow} to="/admin" onClick={onDone}>
          관리자 페이지
        </Link>
      )}
      <button
        type="button"
        className={s.accountRow}
        onClick={() => {
          onDone()
          void auth.logout()
        }}
      >
        로그아웃
      </button>
    </div>
  )
}
