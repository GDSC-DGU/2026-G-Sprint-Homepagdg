import { useAuth } from '@/features/auth/authContext'
import { usePageTitle } from '@/hooks/usePageTitle'
import { Activities } from './Activities'
import { HomeEnd } from './HomeEnd'
import { HomeHero } from './HomeHero'
import { HomeProjects } from './HomeProjects'
import { HomeSchedule } from './HomeSchedule'

/**
 * 홈 (2026-12-23 새 디자인).
 * 1 첫 화면: 이름 + 한 줄 + 버튼 + 활동 사진 · 2 하는 일(옅은 회색): 활동을 고르면 사진이 바뀐다
 * 3 서비스 네 개 · 4 다가오는 일정 세 개(옅은 회색) · 5 마지막 권유
 * 로그인한 회원에게는 첫 버튼이 팀원 찾기로 바뀌고 마지막 권유가 빠진다.
 * 문구는 content/home.ts.
 */
export function HomePage() {
  usePageTitle()
  const member = Boolean(useAuth().user)
  return (
    <>
      <HomeHero member={member} />
      <Activities />
      <HomeProjects />
      <HomeSchedule />
      {!member && <HomeEnd />}
    </>
  )
}
