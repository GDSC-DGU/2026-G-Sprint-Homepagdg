import { createBrowserRouter, createHashRouter, createMemoryRouter, type RouteObject } from 'react-router-dom'
import { LOGIN_OPEN, TEAMS_OPEN } from '@/config/openParts'
import { NEWS_LIVE } from '@/config/site'
import { HomePage } from '@/features/home/HomePage'
import { AppLayout } from '@/features/layout/AppLayout'
import { ErrorPage } from '@/features/pages/ErrorPage'
import { AdminApp, ApplyPage, ArchivePage, CommunityPage, InvitePage, LoginPage, MovedTo, NewsPage, NewsPostPage, NotFoundPage, PrivacyPage, ProjectPage, RecruitsPage, SearchPage, TeamsPage, TeamsPostPage, TeamsWritePage } from './lazyPages'
import { enableViewTransitions } from './viewTransitions'

/** 공개 페이지. 새 페이지를 만들면 여기에 한 줄 더한다 */
const PAGE_ROUTES: RouteObject[] = [
  { index: true, element: <HomePage /> },
  // 아카이브: 프로젝트 · 세미나 (메뉴 '프로젝트' 자리, 4기 Organizer 2026-11-04)
  { path: 'archive', element: <ArchivePage /> },
  { path: 'archive/:projectId', element: <ProjectPage /> },
  { path: 'projects', element: <MovedTo pathname="/archive" /> },
  // 소개: 예전 커뮤니티 (메뉴 '커뮤니티' 자리, 4기 Organizer 2026-11-05)
  { path: 'about', element: <CommunityPage /> },
  { path: 'community', element: <MovedTo pathname="/about" /> },
  { path: 'recruits', element: <RecruitsPage /> },
  // 지원서 (P-RCT-03): 지원하기 첫 화면의 '지원하기'로 온다. 백엔드 전에는 예시 지원서 (features/apply/data/applyRepo.ts 의 APPLY_SAMPLE)
  { path: 'recruits/apply', element: <ApplyPage /> },
  // 팀원 찾기: VITE_TEAMS=live 전에는 예시 게시판이라 운영에서는 없는 주소다 (config/openParts.ts, features/teams/data/teamsRepo.ts)
  ...(TEAMS_OPEN
    ? [
        { path: 'teams', element: <TeamsPage /> },
        { path: 'teams/write', element: <TeamsWritePage mode="create" /> },
        { path: 'teams/:postId', element: <TeamsPostPage /> },
        { path: 'teams/:postId/edit', element: <TeamsWritePage mode="edit" /> },
      ]
    : []),
  // 소식: 운영진이 관리자 페이지에서 쓴 공지, 세션, 행사. 게시판 API 를 켜기 전에는 없는 주소다
  ...(NEWS_LIVE
    ? [
        { path: 'news', element: <NewsPage /> },
        { path: 'news/:postId', element: <NewsPostPage /> },
      ]
    : []),
  // 검색: 머리말 돋보기 · Ctrl/⌘ + K. 검색어는 ?q= (예전에는 창이었다)
  { path: 'search', element: <SearchPage /> },
  // 로그인 · 초대 · 관리자는 운영에서 실제 로그인을 켠 뒤에만 있는 주소다 (config/openParts.ts)
  ...(LOGIN_OPEN
    ? [
        // 로그인 (P-COM-010): 회원 · 운영진 모두 Google 로그인. ?next= 로 보던 페이지로 돌아간다 (features/auth)
        { path: 'login', element: <LoginPage /> },
        // 초대 메일의 링크 /invite#invitationToken=… 로 들어와 Google 계정을 연결한다 (P-COM-006 · 007, F-AUTH-003)
        { path: 'invite', element: <InvitePage /> },
      ]
    : []),
  // 개인정보 처리방침 (P-COM-008): Google 로그인 동의 화면에 등록하는 주소. 내용은 src/content/privacy.ts
  { path: 'privacy', element: <PrivacyPage /> },
]

const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    // 화면을 그리다 오류가 나면 흰 화면 대신 안내를 보여준다
    errorElement: <ErrorPage />,
    children: [...PAGE_ROUTES, { path: '*', element: <NotFoundPage /> }],
  },
  /**
   * 관리자 화면 (/admin, /admin/boards/teams …. 예전 /admin/login 은 /login 으로 넘긴다): 공개 사이트 틀(머리말 · 꼬리말 · 페이지 전환) 밖의 관리자 전용 틀.
   * 코드는 들어올 때 받는다 (공개 페이지 첫 JS 에 넣지 않음). 하위 주소는 features/admin/routes.tsx, 화면 목록은 features/admin/screens.ts.
   */
  ...(LOGIN_OPEN ? [{ path: 'admin/*', element: <AdminApp />, errorElement: <ErrorPage /> }] : []),
]

/**
 * 보통은 /projects 같은 주소(browser).
 * 서버 설정 없이 파일만 올리는 미리보기에서는 #/projects 주소(hash)를 쓴다: VITE_ROUTER=hash
 * 파일 미리보기 창처럼 about:srcdoc · blob: 주소에서 열리면 그 주소로는 URL 을 만들 수 없어서
 * ('Failed to construct URL: Invalid URL') 메모리 라우터를 쓴다. 처음 위치는 #/projects 같은 해시에서 읽는다.
 */
function createRouter() {
  if (!/^https?:$/.test(window.location.protocol)) {
    const start = window.location.hash.replace(/^#/, '') || '/'
    return createMemoryRouter(routes, { initialEntries: [start.startsWith('/') ? start : `/${start}`] })
  }
  return import.meta.env.VITE_ROUTER === 'hash' ? createHashRouter(routes) : createBrowserRouter(routes)
}

export const router = createRouter()

// 페이지를 옮길 때 머리말은 두고 본문만 부드럽게 바꾼다 (지원하지 않는 브라우저 · 동작 줄이기는 그대로)
enableViewTransitions(router)
