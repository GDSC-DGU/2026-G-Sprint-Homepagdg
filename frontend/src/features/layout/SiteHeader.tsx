import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { SITE_MENU } from '@/config/menu'
import { AccountTools } from './AccountTools'
import { BrandLink } from './BrandLink'
import { SearchDialog } from './SearchDialog'
import { SitemapMenu } from './SitemapMenu'
import s from './layout.module.css'

/** 조금이라도 내려가면 머리말에 흰 바탕 + 1px 선 */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 2)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return scrolled
}

/**
 * 내리면 머리말을 숨기고, 올리면 다시 보인다.
 * - 맨 위 근처(머리말 높이 이내)에서는 늘 보인다. 5px 안쪽으로 조금 움직인 것은 무시한다.
 * - 페이지 바닥에 닿아 튕기는 동안에는 바꾸지 않는다. keep 이면(메뉴 · 검색 창이 열림, 초점이 머리말 안) 숨기지 않는다.
 */
function useHideOnScroll(keep: boolean): boolean {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    if (keep) return
    let last = window.scrollY
    const DELTA = 5
    const TOP = 80
    const on = () => {
      const y = window.scrollY
      if (y <= TOP) {
        setHidden(false)
        last = y
        return
      }
      if (Math.abs(y - last) <= DELTA) return
      if (y > last) setHidden(true)
      else if (y + window.innerHeight < document.documentElement.scrollHeight) setHidden(false)
      last = y
    }
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [keep])
  return hidden && !keep
}

/**
 * 머리말 아래에 검정 섹션(data-band='dark')이 깔려 있으면 머리말 글자도 흰색으로 (지원하기 첫 화면).
 * 스크롤 · 크기 변경 · 본문이 바뀔 때 다시 잰다 (한 프레임에 한 번).
 */
function useOnDark(key: string): boolean {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    let raf = 0
    const check = () => {
      raf = 0
      const y = 36 // 머리말 띠(72)의 가운데
      let on = false
      for (const el of document.querySelectorAll('[data-band="dark"]')) {
        const r = el.getBoundingClientRect()
        if (r.top <= y && r.bottom >= y) {
          on = true
          break
        }
      }
      setDark(on)
    }
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(check)
    }
    queue()
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    const mo = new MutationObserver(queue)
    mo.observe(document.getElementById('main') ?? document.body, { childList: true, subtree: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
      mo.disconnect()
    }
  }, [key])
  return dark
}

/**
 * 모든 페이지 공통 머리말 (2026-12-23 새 디자인).
 * - 넓은 화면(768 이상): 왼쪽 로고와 이름, 오른쪽 메뉴 네 개 · 검색 · 로그인. 지금 페이지는 굵게.
 * - 폰: 로고 · 검색 · 메뉴 버튼. 메뉴를 누르면 화면을 채우는 목록이 열린다 (SitemapMenu).
 * - 맨 위에서는 바탕이 비치고, 내려가면 흰 바탕 + 1px 선. 내리면 숨고 올리면 나타난다.
 * - 홈은 첫 화면에 동아리 이름이 크게 있어 로고만 둔다.
 * 검색은 Ctrl/⌘ + K 로도 연다.
 */
export function SiteHeader() {
  const scrolled = useScrolled()
  // 메뉴 · 검색 창은 '연 주소' 를 기억하고, 지금 주소가 같을 때만 열려 있다.
  // 주소가 바뀌면(뒤로 가기 · 폰의 뒤로 단추 포함) 저절로 닫힌다 (QA 2026-11-05: 열린 메뉴가 새 페이지 위에 남았다)
  const { pathname, search } = useLocation()
  const here = `${pathname}${search}`
  const hereRef = useRef(here)
  const [searchAt, setSearchAt] = useState<string | null>(null)
  const [menuAt, setMenuAt] = useState<string | null>(null)
  const searchOpen = searchAt === here
  const menuOpen = menuAt === here
  const [focusIn, setFocusIn] = useState(false)
  const hidden = useHideOnScroll(searchOpen || menuOpen || focusIn)
  useEffect(() => {
    hereRef.current = here
  }, [here])
  const onDark = useOnDark(here) && !scrolled
  const menuBtnRef = useRef<HTMLButtonElement>(null)
  const searchBtnRef = useRef<HTMLButtonElement>(null)

  // Ctrl/⌘ + K 로 어디서든 검색 창을 연다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setMenuAt(null)
        setSearchAt(hereRef.current)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const openSearch = () => {
    setMenuAt(null)
    setSearchAt(here)
  }

  return (
    <>
      <header
        className={s.header}
        data-site-header=""
        data-scrolled={scrolled || undefined}
        data-hidden={hidden || undefined}
        onFocus={() => setFocusIn(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusIn(false)
        }}
      >
        <div className={`container ${s.bar} ${onDark ? 'on-dark' : ''}`}>
          <BrandLink withName={pathname !== '/'} />
          <nav className={s.nav} aria-label="주 메뉴">
            {SITE_MENU.map((m) => (
              <NavLink key={m.id} to={m.to} className={s.navLink}>
                {m.label}
              </NavLink>
            ))}
          </nav>
          <button ref={searchBtnRef} type="button" className={s.iconBtn} aria-haspopup="dialog" aria-expanded={searchOpen} aria-keyshortcuts="Control+K Meta+K" onClick={openSearch}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L21 21" />
            </svg>
            <span className="visually-hidden">검색 열기</span>
          </button>
          <div className={s.accountSlot}>
            <AccountTools />
          </div>
          <button ref={menuBtnRef} type="button" className={`${s.iconBtn} ${s.menuBtn}`} aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuAt(here)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 8h16M4 16h16" />
            </svg>
            <span className="visually-hidden">메뉴 열기</span>
          </button>
        </div>
      </header>
      {/* 메뉴 안에서 연 검색을 닫으면 메뉴는 이미 닫혀 있다: 초점은 머리말의 메뉴 버튼으로 */}
      <SearchDialog open={searchOpen} onClose={() => setSearchAt(null)} returnFallbacks={[searchBtnRef, menuBtnRef]} />
      <SitemapMenu open={menuOpen} onClose={() => setMenuAt(null)} onSearch={openSearch} />
    </>
  )
}
