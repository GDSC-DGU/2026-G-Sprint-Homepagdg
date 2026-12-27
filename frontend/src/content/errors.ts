/**
 * 없는 주소(404)와 오류 화면 문구 (2026-12-23 새 디자인). 배열은 한 칸이 한 줄이다.
 * 404 의 '다른 페이지 둘러보기' 목록은 검색의 '바로 가기'와 같은 줄을 쓴다 (content/search.ts 의 SEARCH_PAGES).
 * 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장).
 */

export const NOT_FOUND = {
  title: ['페이지를', '찾을 수 없습니다'],
  lead: ['주소가 잘못되었거나', '삭제된 페이지입니다.'],
  home: '홈으로 가기',
  others: '다른 페이지 둘러보기',
} as const

/** 화면을 그리거나 받아 오다 오류가 났을 때 */
export const PAGE_ERROR = {
  title: ['화면을', '불러오지 못했습니다'],
  lead: ['새로 고침해도 같은 화면이 나오면', '아래 이메일로 알려 주세요.'],
  reload: '새로 고침하기',
  home: '홈으로 가기',
  /** 인터넷이 끊겨 페이지를 받지 못했을 때 */
  offline: { title: ['인터넷 연결을', '확인해 주세요'], lead: ['연결되면 자동으로', '다시 불러옵니다.'] },
} as const
