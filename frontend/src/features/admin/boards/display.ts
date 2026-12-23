import { ADMIN_SAMPLE } from '../sample'
import { COMMUNITY_CATEGORIES, TEAMS_CATEGORIES, type BoardId, type PostCategory } from '../data/boards/types'

/**
 * 분류. 소식은 운영진이 쓰는 공지 · 세션 · 행사. 회원 글(정보 공유 · 기타)은 공개 사이트에 그 게시판이 없어 예시 화면에서만 보인다.
 */
export const boardCategories = (board: BoardId): readonly PostCategory[] =>
  board === 'teams' ? TEAMS_CATEGORIES : ADMIN_SAMPLE ? COMMUNITY_CATEGORIES : COMMUNITY_CATEGORIES.filter((c) => c === '공지' || c === '세션' || c === '행사')

/** 게시판마다 글을 부르는 말: 팀원 찾기는 '글', 소식은 '소식' */
export const POST_NOUN: Record<BoardId, string> = { teams: '글', community: '소식' }

/** '김민준 4기'. 기수를 모르거나 운영진이면 이름만 */
export const authorText = (p: { authorName: string; authorGeneration?: number | null }) => (p.authorGeneration ? `${p.authorName} ${p.authorGeneration}기` : p.authorName)
