import { ButtonLink, useAdminTitle } from '../ui'
import s from './admin.module.css'

/** 관리자 틀 안의 없는 주소 */
export function AdminRoutesNotFound() {
  useAdminTitle('페이지 없음')
  return (
    <div className={s.box}>
      <h1 className={s.boxTitle}>페이지를 찾을 수 없습니다</h1>
      <p>주소가 잘못되었거나 삭제된 페이지입니다.</p>
      <div className={s.boxActions}>
        <ButtonLink variant="secondary" to="/admin">
          대시보드로 가기
        </ButtonLink>
      </div>
    </div>
  )
}
