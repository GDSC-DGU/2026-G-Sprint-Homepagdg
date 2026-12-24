import type { Place, PlaceId } from '@/domain/types'

/**
 * 메뉴에 있는 페이지의 이름과 주소. 머리말 메뉴(config/menu.ts), 화면 제목, 검색 결과가 이 이름을 같이 쓴다.
 * 순서는 홈 → 소개 → 아카이브 → 팀원 찾기 → 지원하기. 페이지를 옮길 때 어느 쪽으로 넘길지는 app/viewTransitions.ts 가 정한다.
 * 페이지를 더하려면: domain/types.ts 의 PlaceId 에 이름 추가 → 여기 한 줄 → app/router.tsx 에 페이지.
 */
export const PLACES: readonly Place[] = [
  { id: 'about', label: 'GDGoC DGU', path: '/' },
  // 소개: 예전 '커뮤니티' 자리 (4기 Organizer 2026-11-05). 예전 /community 주소는 router 가 /about 으로 옮긴다
  { id: 'community', label: '소개', path: '/about' },
  // 아카이브: 프로젝트와 세미나를 한곳에 (4기 Organizer 2026-11-04)
  { id: 'projects', label: '아카이브', path: '/archive' },
  // '팀원 모집' 은 동아리 모집으로 읽혀서(2026-10 점검) 멤버끼리 팀을 찾는 게시판이라는 뜻이 드러나게 '팀원 찾기'
  { id: 'teams', label: '팀원 찾기', path: '/teams' },
  { id: 'recruits', label: '지원하기', path: '/recruits' },
]

export const PLACE_BY_ID: Readonly<Record<PlaceId, Place>> = Object.fromEntries(PLACES.map((p) => [p.id, p])) as Record<PlaceId, Place>
