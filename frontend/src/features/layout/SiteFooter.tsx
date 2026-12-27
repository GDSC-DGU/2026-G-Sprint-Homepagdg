import { Link } from 'react-router-dom'
import { NEWS_LIVE, SITE } from '@/config/site'
import { CHAPTER } from '@/content'
import s from './layout.module.css'

interface Channel {
  id: string
  label: string
  href: string
  /** 새 창으로 여는 바깥 주소 (메일은 아님) */
  external: boolean
}

/** 주소가 확인된 채널만 (src/content/chapter.json, config/site.ts). 디스코드는 주소를 받으면 보인다 */
const CHANNELS: Channel[] = (
  [
    { id: 'instagram', label: '인스타그램', href: SITE.links.instagram, external: true },
    SITE.links.youtube ? { id: 'youtube', label: '유튜브', href: SITE.links.youtube, external: true } : null,
    CHAPTER.github ? { id: 'github', label: 'GitHub', href: CHAPTER.github, external: true } : null,
    SITE.links.discord ? { id: 'discord', label: '디스코드', href: SITE.links.discord, external: true } : null,
    CHAPTER.email ? { id: 'mail', label: '이메일', href: `mailto:${CHAPTER.email}`, external: false } : null,
  ] as (Channel | null)[]
).filter((c): c is Channel => c !== null)

/**
 * 꼬리말 (2026-12-23 새 디자인): 옅은 회색 면 가운데에 링크 한 줄과 주소 한 줄.
 * F-COM-002 · 005: 문의 채널과 개인정보 처리방침은 모든 화면 아래에 있다. 관리자 로그인 링크는 두지 않는다 (머리말에서 로그인).
 */
export function SiteFooter() {
  return (
    <footer className={s.footer}>
      <div className="container">
        <div className={s.footerInner}>
          <ul className={s.footerLinks}>
            {NEWS_LIVE && (
              <li>
                <Link className={s.footerLink} to="/news">
                  소식
                </Link>
              </li>
            )}
            {CHANNELS.map((c) => (
              <li key={c.id}>
                <a className={s.footerLink} href={c.href} {...(c.external ? { target: '_blank', rel: 'noreferrer' } : {})}>
                  {c.label}
                  {c.external && <span className="visually-hidden"> (새 창)</span>}
                </a>
              </li>
            ))}
            <li>
              <Link className={s.footerLink} to="/privacy">
                개인정보 처리방침
              </Link>
            </li>
          </ul>
          <p className={s.footerAddress}>GDGoC DGU, {SITE.address}</p>
        </div>
      </div>
    </footer>
  )
}
