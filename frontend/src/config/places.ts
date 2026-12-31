import type { Place, PlaceId } from '@/domain/types'

/**
 * 메뉴에 있는 페이지의 이름과 주소. 머리말 메뉴(config/menu.ts), 화면 제목, 검색 결과가 이 이름을 같이 쓴다.
 * 순서는 홈 → 소개 → 아카이브 → 커뮤니티 → 지원하기. 페이지를 옮길 때 어느 쪽으로 넘길지는 app/viewTransitions.ts 가 정한다.
 * 페이지를 더하려면: domain/types.ts 의 PlaceId 에 이름 추가 → 여기 한 줄 → app/router.tsx 에 페이지.
 */
export const PLACES: readonly Place[] = [
  { id: 'about', label: 'GDGoC DGU', path: '/' },
  // 소개: 안쪽 id 는 예전 이름인 community 그대로다. 지금의 메뉴 '커뮤니티'(id teams)와 다르다 (4기 Organizer 2026-11-05). 주소 /community 는 router 가 메뉴의 커뮤니티(/teams)로 옮긴다
  { id: 'community', label: '소개', path: '/about' },
  // 아카이브: 프로젝트와 세미나를 한곳에 (4기 Organizer 2026-11-04)
  { id: 'projects', label: '아카이브', path: '/archive' },
  // 커뮤니티: 멤버끼리 프로젝트 · 스터디 팀원을 찾는 게시판. 예전 이름은 '팀원 찾기' (4기 Organizer 2026-12-25). 코드의 주석에는 예전 이름이 남아 있다
  { id: 'teams', label: '커뮤니티', path: '/teams' },
  { id: 'recruits', label: '지원하기', path: '/recruits' },
]

export const PLACE_BY_ID: Readonly<Record<PlaceId, Place>> = Object.fromEntries(PLACES.map((p) => [p.id, p])) as Record<PlaceId, Place>
