import { Link } from 'react-router-dom'
import { NOT_FOUND } from '@/content/errors'
import { SEARCH_PAGES } from '@/content/search'
import { Chevron } from '@/features/common/Glyphs'
import { Notice } from '@/features/common/Notice'
import { usePageTitle } from '@/hooks/usePageTitle'
import s from './errors.module.css'

/** 없는 주소. 머리말과 꼬리말 안에서 보인다. 안내 → 홈으로 → 메뉴에 있는 페이지 목록 */
export function NotFoundPage() {
  usePageTitle('페이지 없음')
  return (
    <Notice
      title={NOT_FOUND.title}
      lead={NOT_FOUND.lead}
      actions={
        <Link className="btn-primary" to="/">
          {NOT_FOUND.home}
        </Link>
      }
    >
      <nav className={s.others} aria-labelledby="others-title">
        <h2 id="others-title">{NOT_FOUND.others}</h2>
        <ul>
          {SEARCH_PAGES.filter((p) => p.quick).map((p) => (
            <li key={p.id}>
              <Link to={p.to}>
                <b>{p.title}</b>
                <span>{p.summary}</span>
                <Chevron />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </Notice>
  )
}
