import { useState, type MouseEvent } from 'react'
import { koreanDate, PRIVACY_EFFECTIVE_DATE, PRIVACY_INTRO, PRIVACY_SECTIONS, type PolicyBlock } from '@/content/privacy'
import { Chevron } from '@/features/common/Glyphs'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useHashScroll } from './community/useHashScroll'
import s from './privacy.module.css'

/** 목차를 누르면 그 조항으로 (hash 주소 미리보기에서도 되게 주소 대신 직접 옮기고, 초점도 제목으로) */
function jump(e: MouseEvent<HTMLAnchorElement>, id: string) {
  const target = document.getElementById(id)
  if (!target) return
  e.preventDefault()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  target.focus({ preventScroll: true })
}

/** 표의 role 은 폰에서 CSS 가 표를 줄로 바꿔도 읽기 프로그램이 표로 읽게 하려고 적는다 */
function Block({ block }: { block: PolicyBlock }) {
  if (block.kind === 'p') return <p>{block.text}</p>
  if (block.kind === 'list') {
    return (
      <ul className={s.list}>
        {block.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    )
  }
  if (block.kind === 'terms') {
    return (
      <dl className={s.terms}>
        {block.items.map((x) => (
          <div key={x.name}>
            <dt>{x.name}</dt>
            <dd>
              {x.href ? (
                <a className="link-text" href={x.href}>
                  {x.text}
                </a>
              ) : (
                x.text
              )}
            </dd>
          </div>
        ))}
      </dl>
    )
  }
  return (
    <table className={s.table} role="table">
      <caption className="visually-hidden">{block.caption}</caption>
      <thead role="rowgroup">
        <tr role="row">
          {block.head.map((h) => (
            <th key={h} scope="col" role="columnheader">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {block.rows.map(([name, text]) => (
          <tr key={name} role="row">
            <th scope="row" role="rowheader">
              {name}
            </th>
            <td role="cell">{text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** 목차: 넓은 화면은 늘 펼친 두 단, 폰은 누르면 펼쳐진다 */
function Toc() {
  const [open, setOpen] = useState(false)
  return (
    <nav className={s.toc} aria-label="목차">
      <h2>목차</h2>
      <button type="button" aria-expanded={open} aria-controls="privacy-toc" onClick={() => setOpen(!open)}>
        목차
        <Chevron />
      </button>
      <ol id="privacy-toc" data-open={open || undefined} style={{ gridTemplateRows: `repeat(${Math.ceil(PRIVACY_SECTIONS.length / 2)}, auto)` }}>
        {PRIVACY_SECTIONS.map((sec, i) => (
          <li key={sec.id}>
            <a href={`#${sec.id}`} onClick={(e) => jump(e, sec.id)}>
              {i + 1}. {sec.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/**
 * 개인정보 처리방침 (/privacy, P-COM-008 · F-COM-005). 내용은 src/content/privacy.ts.
 * 이름 · 시행일 → 머리글 → 목차 → 조항 1 ~ N. 읽는 글이라 한 단 720, 왼쪽 맞춤.
 * Google 로그인 동의 화면 · 꼬리말 · 로그인 화면 · 지원서 동의란이 이 주소로 온다. /privacy#ai 처럼 조항으로 바로 올 수도 있다.
 */
export function PrivacyPage() {
  usePageTitle('개인정보 처리방침')
  useHashScroll(true)
  return (
    <div className="container">
      <div className={s.page}>
        <h1>
          개인정보 <span>처리방침</span>
        </h1>
        <p className={s.date}>
          시행일 <time dateTime={PRIVACY_EFFECTIVE_DATE}>{koreanDate(PRIVACY_EFFECTIVE_DATE)}</time>
        </p>
        <p className={s.intro}>{PRIVACY_INTRO}</p>
        <Toc />
        {PRIVACY_SECTIONS.map((sec, i) => (
          <section key={sec.id} className={s.section} aria-labelledby={sec.id}>
            <h2 id={sec.id} tabIndex={-1}>
              {i + 1}. {sec.title}
            </h2>
            {sec.blocks.map((b, j) => (
              <Block key={j} block={b} />
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
