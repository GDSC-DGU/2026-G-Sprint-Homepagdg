import { BOARD_FILES_LIVE, PROJECTS_LIVE, PROTOTYPE } from '@/config/site'

/**
 * '예시 화면' 표시를 붙일지.
 * - 프로토타입 보기(개발 화면 · 테스트 · VITE_PROTOTYPE=true 빌드): false. 운영 중인 관리자 화면처럼 '예시' 표시 없이 보인다
 * - 프로토타입을 끈 공개 배포: true. 탭 제목 '(예시)' · 사이드바 '예시 화면 · 예시 데이터' · 로그인 화면의 예시 계정 안내가 붙는다
 * 데이터(게시판 · 사용자 · 모집 · 리뷰)는 두 경우 모두 공개 사이트와 같은 자료에서 만든다 (data 아래 구역마다 seed.ts).
 */
export const ADMIN_SAMPLE = !PROTOTYPE

/** 예시 화면에서만 붙이는 문구 (프로토타입 보기에서는 빈 글자) */
export const sampleOnly = (text: string): string => (ADMIN_SAMPLE ? text : '')

/** 모집 화면(회차 · 지원폼 · 평가 기준)이 실제 서버에 저장하는지 (VITE_ADMIN_RECRUIT=live). 켜면 '이 탭에서만 바뀐다'는 예시 안내가 모집에는 맞지 않다 */
export const ADMIN_RECRUIT_LIVE = import.meta.env.VITE_ADMIN_RECRUIT === 'live'
/** 사용자 화면(사용자 · 변경 이력)이 실제 서버를 쓰는지 (VITE_ADMIN_USERS=live) */
export const ADMIN_USERS_LIVE = import.meta.env.VITE_ADMIN_USERS === 'live'
/** 지원자 심사가 실제 서버를 쓰는지 (VITE_ADMIN_APPLICANTS=live). 회차는 모집에서, 면접관과 '나'는 사용자에서 오므로 그 둘도 켜야 켜진다 */
export const ADMIN_APPLICANTS_LIVE = ADMIN_RECRUIT_LIVE && ADMIN_USERS_LIVE && import.meta.env.VITE_ADMIN_APPLICANTS === 'live'
/** 메일 문구와 결과 메일이 실제 서버를 쓰는지 (VITE_ADMIN_MAILS=live). 받는 사람이 실제 지원자여야 해서 지원자도 켜야 켜진다. 켜면 진짜 메일이 간다 */
export const ADMIN_MAILS_LIVE = ADMIN_APPLICANTS_LIVE && import.meta.env.VITE_ADMIN_MAILS === 'live'
/** 프로젝트 화면이 실제 서버를 쓰는지 (VITE_PROJECTS=live. 공개 아카이브와 함께 켜진다) */
export const ADMIN_PROJECTS_LIVE = PROJECTS_LIVE
/** 게시판 화면(팀원 찾기 · 소식)과 대시보드의 최근 글 · 댓글이 실제 서버를 쓰는지 (VITE_ADMIN_BOARDS=live) */
export const ADMIN_BOARDS_LIVE = import.meta.env.VITE_ADMIN_BOARDS === 'live'
/** 소식 쓰기에 첨부 칸을 보일지. 예시 데이터에서는 늘 보이고, 실제 서버면 버킷이 준비된 뒤(VITE_BOARD_FILES=live)에 보인다 */
export const ADMIN_BOARD_FILES = !ADMIN_BOARDS_LIVE || BOARD_FILES_LIVE

/** 실제 서버를 쓰는 구역 이름 (왼쪽 메뉴의 예시 안내). 없으면 모두 예시 데이터 */
export const LIVE_PARTS: readonly string[] = [...(ADMIN_BOARDS_LIVE ? ['팀원 찾기', '소식'] : []), ...(ADMIN_PROJECTS_LIVE ? ['프로젝트'] : []), ...(ADMIN_RECRUIT_LIVE ? ['모집 회차', '지원서 질문', '평가 기준'] : []), ...(ADMIN_APPLICANTS_LIVE ? ['지원자'] : []), ...(ADMIN_MAILS_LIVE ? ['메일 문구'] : []), ...(ADMIN_USERS_LIVE ? ['사용자'] : [])]
