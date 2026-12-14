import type { AdminArea } from './data/permissions'

/**
 * 관리자 화면 목록 (명세서 '01) 화면 명세서'의 P-ACM · ABD · APJ · ACT · AMB · ARC, v1.2).
 * 라우트(routes.tsx) · 사이드바(shell/menu.ts) · '만드는 중' 자리(ui/ScreenPlaceholder) · 테스트가 이 목록 하나를 본다.
 * 주소가 있는 '페이지'만 여기 있고, 팝업은 그 팝업을 부르는 페이지의 popups 에 적는다 (팝업은 구역 폴더 안 부품).
 * 주인: 기초(1단계). 2단계는 고치지 않는다 (주소 · 내보낼 이름의 약속).
 */
export type AdminSection = 'boards' | 'projects' | 'contents' | 'users' | 'recruit'

export interface AdminScreen {
  /** 화면 ID (P-ABD-01) */
  id: string
  /** 주소. ':applicantId' 처럼 경로 변수는 react-router 표기 */
  path: string
  title: string
  /** 명세 비고를 줄인 한 줄 (페이지 머리 설명 기본값) */
  summary: string
  /** 팀 와이어프레임 번호 */
  figma: string
  /** 이 화면의 기능 ID */
  functions: string
  area: AdminArea
  /** 구역 폴더 (src/features/admin/{section}) */
  section?: AdminSection
  /** 구역 폴더 index.ts 가 내보낼 페이지 컴포넌트 이름 */
  page?: string
  /** 이 페이지가 부르는 팝업 (P-ID 이름 · 기능) */
  popups?: readonly string[]
}

export const ADMIN_SCREENS = [
  // 관리자 따로 로그인은 없앴다 (F-AUTH-004 삭제): 예전 주소는 공개 로그인(/login, P-COM-010)으로 넘긴다
  { id: 'P-ACM-01', path: '/admin/login', title: '관리자 로그인', summary: '공개 로그인 화면으로 넘깁니다. 운영진(ADMIN)만 관리자 화면에 들어옵니다.', figma: '06 · 06-2', functions: 'F-AUTH-001', area: 'dashboard' },
  { id: 'P-ACM-03', path: '/admin', title: '대시보드', summary: '로그인 후 첫 화면입니다.', figma: '07', functions: 'F-OPS-002', area: 'dashboard' },
  {
    id: 'P-ABD-01',
    path: '/admin/boards/teams',
    title: 'Teams 게시판 관리',
    summary: 'Teams 게시글과 댓글을 찾아보고 삭제합니다.',
    figma: '07-1',
    functions: 'F-BRD-009',
    area: 'boards',
    section: 'boards',
    page: 'TeamsBoardPage',
  },
  {
    id: 'P-ABD-02',
    path: '/admin/boards/community',
    title: 'Community 게시판 관리',
    summary: 'Community 게시글과 댓글을 분류별로 찾아보고 삭제합니다. 관리자 게시글은 음영으로 구분하고 [수정]으로 고칩니다.',
    figma: '07-2',
    functions: 'F-BRD-009 · 010',
    area: 'boards',
    section: 'boards',
    page: 'CommunityBoardPage',
  },
  {
    id: 'P-ABD-03',
    path: '/admin/boards/community/write',
    title: 'Community 게시글 작성',
    summary: '공지 · 세션 · 행사를 포함한 모든 분류로 운영진 이름의 글을 게시하고, 운영진 글을 수정합니다 (?id=).',
    figma: '07-2-1',
    functions: 'F-BRD-010',
    area: 'boards',
    section: 'boards',
    page: 'CommunityWritePage',
  },
  {
    id: 'P-APJ-01',
    path: '/admin/projects',
    title: '프로젝트 관리',
    summary: '공개 · 비공개 프로젝트를 모두 보고 공개 여부를 바로 바꾸거나 등록 · 수정 · 삭제합니다.',
    figma: '07-7',
    functions: 'F-PRJ-003',
    area: 'projects',
    section: 'projects',
    page: 'ProjectListPage',
  },
  {
    id: 'P-APJ-02',
    path: '/admin/projects/write',
    title: '프로젝트 등록 · 수정',
    summary: '썸네일 · 제목 · 간단한 설명 · 기수와 상세 설명 · 추가 이미지 · 팀원 · 링크를 입력해 프로젝트를 등록합니다. 목록의 [수정]으로 들어오면 수정 모드(?id=)입니다.',
    figma: '07-7-1',
    functions: 'F-PRJ-003',
    area: 'projects',
    section: 'projects',
    page: 'ProjectWritePage',
  },
  {
    id: 'P-ACT-01',
    path: '/admin/contents',
    title: '홈페이지 콘텐츠 관리',
    summary: '홈 활동 사진 · 지난 기수 리뷰 · 모집 포스터를 관리합니다.',
    figma: '07-8',
    functions: 'F-OPS-001',
    area: 'contents',
    section: 'contents',
    page: 'ContentsPage',
    popups: ['P-ACT-02 리뷰 추가 · 수정 (F-OPS-001)'],
  },
  {
    id: 'P-AMB-01',
    path: '/admin/users',
    title: '사용자 관리',
    summary: '운영진 · 일반 회원을 추가 · 수정하고, 활성 상태와 Google 계정 연결(초대 링크)을 관리합니다.',
    figma: '07-3',
    functions: 'F-AUTH-003 · 007 · 008',
    area: 'users',
    section: 'users',
    page: 'UsersPage',
    popups: ['P-AMB-02 사용자 추가 · 수정 (F-AUTH-008)', 'P-AMB-04 Google 계정 연결 해제 확인 (F-AUTH-003)'],
  },
  {
    id: 'P-AMB-03',
    path: '/admin/users/history',
    title: '사용자 변경 이력',
    summary: '누가 언제 어떤 사용자에게 무엇을 했는지 최근 30일부터 최신순으로 봅니다.',
    figma: '07-3-5',
    functions: 'F-AUTH-009',
    area: 'users',
    section: 'users',
    page: 'UserHistoryPage',
  },
  {
    // 새 화면 (명세 RCT-006~008, 2026-12-14): 화면 명세서에는 아직 없다
    id: 'P-ARC-11',
    path: '/admin/recruit/rounds',
    title: '모집 회차',
    summary: '기수마다 모집 회차를 만들고 지원 기간 · 지원 파트를 정합니다. 지원폼을 게시한 뒤 게시 예약하면 기간에 맞춰 모집이 열립니다.',
    figma: '-',
    functions: 'F-RCT-001',
    area: 'recruit',
    section: 'recruit',
    page: 'RecruitRoundsPage',
    popups: ['모집 회차 만들기 · 수정'],
  },
  {
    id: 'P-ARC-01',
    path: '/admin/recruit/form',
    title: '지원폼 작성',
    summary: '회차마다 지원서 질문을 정해 저장하고 게시합니다. 저장할 때마다 새 버전이 되고, 게시한 버전만 지원자에게 보입니다.',
    figma: '07-4',
    functions: 'F-RCT-002',
    area: 'recruit',
    section: 'recruit',
    page: 'RecruitFormPage',
    popups: ['P-ARC-10 지원서 미리보기 (F-RCT-002)'],
  },
  {
    id: 'P-ARC-07',
    path: '/admin/recruit/form/criteria',
    title: '평가 기준 설정',
    summary: '자동 점수(AI 채점)에 쓰는 평가 항목과 가중치(합계 100)를 회차마다 정합니다.',
    figma: '07-4-1',
    functions: 'F-RCT-004',
    area: 'recruit',
    section: 'recruit',
    page: 'RecruitCriteriaPage',
  },
  {
    id: 'P-ARC-02',
    path: '/admin/recruit/applicants',
    title: '지원자 관리',
    summary: '모집 회차마다 접수된 지원서를 전형 · 결과별로 보고, 결과를 한꺼번에 바꾸고, 전형을 확정합니다.',
    figma: '07-5',
    functions: 'F-RCT-005 · 006 · 008 · 010',
    area: 'recruit',
    section: 'recruit',
    page: 'ApplicantsPage',
    popups: ['결과 일괄 변경 (API-RCT-019)', '전형 확정 해제 (API-RCT-020)', 'P-ARC-04 · 05 결과 메일 보내기 · 발송 결과 (API-RCT-024~026)', 'P-ARC-09 최종 합격자 사용자 등록 (API-RCT-027)'],
  },
  {
    id: 'P-ARC-03',
    path: '/admin/recruit/applicants/:applicantId',
    title: '지원서 상세',
    summary: '한 지원자의 응답 · AI 점수 · 전형 결과 · 운영진 검토 · 처리 이력을 함께 보고 면접 일정을 정합니다.',
    figma: '07-5-1 · 07-5-6',
    functions: 'F-RCT-005~007',
    area: 'recruit',
    section: 'recruit',
    page: 'ApplicantDetailPage',
    popups: ['이메일 수정 (API-RCT-032)', '지원서 삭제 (API-RCT-033)'],
  },
  {
    id: 'P-ARC-06',
    path: '/admin/recruit/templates',
    title: '이메일 템플릿',
    summary: '전형 결과 메일 4종(서류 합격 · 서류 불합격 · 최종 합격 · 최종 불합격)의 제목과 본문을 고칩니다.',
    figma: '07-6',
    functions: 'F-RCT-009',
    area: 'recruit',
    section: 'recruit',
    page: 'MailTemplatesPage',
  },
] as const satisfies readonly AdminScreen[]

export type AdminScreenId = (typeof ADMIN_SCREENS)[number]['id']

export const screenById = (id: AdminScreenId): AdminScreen => ADMIN_SCREENS.find((x) => x.id === id)!

/** 화면 주소 (링크는 이 함수로: 주소가 바뀌어도 한곳만 고친다) */
export const adminPath = {
  login: '/admin/login',
  dashboard: '/admin',
  teams: '/admin/boards/teams',
  community: '/admin/boards/community',
  communityWrite: (id?: string) => (id ? `/admin/boards/community/write?id=${encodeURIComponent(id)}` : '/admin/boards/community/write'),
  projects: '/admin/projects',
  projectWrite: (id?: string) => (id ? `/admin/projects/write?id=${encodeURIComponent(id)}` : '/admin/projects/write'),
  contents: '/admin/contents',
  users: '/admin/users',
  userHistory: '/admin/users/history',
  recruitRounds: '/admin/recruit/rounds',
  recruitForm: '/admin/recruit/form',
  recruitCriteria: '/admin/recruit/form/criteria',
  applicants: '/admin/recruit/applicants',
  applicant: (id: string) => `/admin/recruit/applicants/${encodeURIComponent(id)}`,
  templates: '/admin/recruit/templates',
  board: (board: 'teams' | 'community') => (board === 'teams' ? '/admin/boards/teams' : '/admin/boards/community'),
} as const
