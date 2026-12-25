/**
 * 검색(/search) 문구와, 검색에 걸리는 페이지 목록 (2026-12-23 새 디자인).
 * {n} = 결과 수, {q} = 검색어, {kind} = 묶음 이름.
 * 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장).
 */
import { LOGIN_OPEN, TEAMS_OPEN } from '@/config/openParts'
import { NEWS_LIVE } from '@/config/site'

export const SEARCH = {
  title: '검색',
  placeholder: '프로젝트, 세미나, 행사 검색',
  clear: '검색어 삭제하기',
  tries: '추천 검색어',
  quick: '바로 가기',
  found: '검색 결과 {n}개',
  count: '{n}개',
  more: '{kind} {n}개 전체 보기',
  keys: '위아래 화살표 키로 이동하고 Enter 키로 열 수 있습니다.',
  none: { title: "'{q}' 검색 결과가 없습니다", body: '프로젝트나 행사, 기술 이름으로 검색해 보세요.' },
  failed: { title: '검색하지 못했습니다', body: '잠시 후 다시 시도해 주세요.', retry: '다시 검색하기' },
} as const

/** 누르면 바로 찾는 말. 결과가 하나 이상 나오는 말만 (search.test 가 확인한다) */
export const SEARCH_TRIES = ['Flutter', 'Gemini', '해커톤', 'MCP', '데모데이', '디자인'] as const

/** 결과 묶음 이름. 점수가 같으면 이 순서로 보인다 */
export const SEARCH_KINDS = { page: '페이지', project: '프로젝트', seminar: '세미나', event: '행사', faq: '자주 묻는 질문' } as const

export interface SearchPage {
  id: string
  title: string
  summary: string
  /** 화면에 보이지 않는, 찾을 때 쓰는 말 */
  keywords: string
  to: string
  /** 검색어가 없을 때 '바로 가기'에도 보인다 */
  quick?: boolean
}

const PAGES: readonly SearchPage[] = [
  { id: 'page-about', title: '소개', summary: '동아리 소개와 4기 일정', keywords: '동아리 커뮤니티 일정 행사 기록 연혁 멤버', to: '/about', quick: true },
  { id: 'page-archive', title: '아카이브', summary: '지난 프로젝트와 세미나 발표', keywords: '프로젝트 세미나 발표 자료', to: '/archive', quick: true },
  { id: 'page-recruits', title: '지원하기', summary: '지원 대상, 활동 내용, 자주 묻는 질문', keywords: '모집 지원 지원서 5기 자격 질문 faq 파트 리크루팅', to: '/recruits', quick: true },
  { id: 'page-teams', title: '팀원 찾기', summary: '프로젝트와 스터디 팀원 모집 글', keywords: '스터디 공모전 프로젝트 팀 모집 게시판', to: '/teams', quick: true },
  { id: 'page-news', title: '소식', summary: '공지와 세션, 행사 소식', keywords: '공지 안내 세션 행사 정보', to: '/news', quick: true },
  { id: 'page-login', title: '로그인', summary: '멤버 로그인', keywords: '로그인 계정 회원', to: '/login' },
  { id: 'page-privacy', title: '개인정보 처리방침', summary: '개인정보 수집, 이용, 보관 안내', keywords: '개인정보 privacy', to: '/privacy' },
]

/** 없는 페이지로 보내지 않게, 소식은 게시판 API 를 켰을 때만, 팀원 찾기와 로그인은 열려 있을 때만 싣는다 */
const OPEN: Record<string, boolean> = { 'page-news': NEWS_LIVE, 'page-teams': TEAMS_OPEN, 'page-login': LOGIN_OPEN }
export const SEARCH_PAGES: readonly SearchPage[] = PAGES.filter((p) => OPEN[p.id] ?? true)
