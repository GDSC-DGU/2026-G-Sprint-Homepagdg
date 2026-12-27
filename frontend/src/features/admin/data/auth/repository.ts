import type { AdminMe } from '../common/accounts'

/**
 * 관리자 화면의 '나' (F-AUTH-007). 관리자 따로 로그인하지 않는다: 공개 사이트의 Google 로그인(features/auth)을 그대로 쓰고,
 * 운영진(ADMIN)이면 관리자 화면에 들어온다. 서버가 생기면 access token 의 사용자가 곧 '나'라 이 창구는 http 구현에서 사라진다.
 * 예시 저장소에서는 예시 데이터의 운영진 계정으로 '들어가' 처리자 기록 · 권한 판단이 예시 데이터 안에서 맞게 돈다.
 */
export interface AuthRepository {
  /** 예시 데이터의 이 사용자로 관리자 화면에 들어간다. 운영진이 아니거나 비활성이면 null */
  enter(userId: string): Promise<AdminMe | null>
  /** 지금 들어와 있는 운영진. 없으면 null */
  me(): Promise<AdminMe | null>
  logout(): Promise<void>
}
