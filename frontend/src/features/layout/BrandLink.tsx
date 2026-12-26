import { Link } from 'react-router-dom'
import s from './layout.module.css'

/** GDG DGU 로고 그림 크기 (public/brand/gdg-dgu-logo.png 원본 비율 그대로) */
const LOGO = { w: 280, h: 137 } as const

/** 머리말 · 폰 메뉴 왼쪽 위: 로고(= 홈) + 이름. 홈은 첫 화면에 이름이 크게 있어 이름을 뺀다 */
export function BrandLink({ withName = true, onClick }: { withName?: boolean; onClick?: () => void }) {
  return (
    <Link className={s.brand} to="/" aria-label="GDGoC DGU 홈" onClick={onClick}>
      <img className={s.brandLogo} src={`${import.meta.env.BASE_URL}brand/gdg-dgu-logo.png`} alt="" width={LOGO.w} height={LOGO.h} />
      {withName && (
        <span className={s.brandName} lang="en">
          GDGoC DGU
        </span>
      )}
    </Link>
  )
}
