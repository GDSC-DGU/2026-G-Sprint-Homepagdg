import { useContext } from 'react'
import { AdminDataContext, type AdminDataValue } from './adminDataContext'
import type { AdminRepositories } from './repositories'

function useAdminData(): AdminDataValue {
  const v = useContext(AdminDataContext)
  if (!v) throw new Error('AdminDataProvider 안에서만 쓸 수 있습니다')
  return v
}

/** 관리자 데이터 창구 (구역별 Repository). 화면은 이것으로 읽고 쓴다 */
export function useAdminRepos(): AdminRepositories {
  return useAdminData().repos
}

/** '예시 데이터 처음으로' */
export function useResetExampleData(): () => Promise<void> {
  return useAdminData().resetExampleData
}
