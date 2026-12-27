/**
 * 소식(/news, /news/<id>) 문구. {gen} = 지금 기수, {n} = 개수, {kind} = 분류나 묶음 이름, {day} · {month} = 날짜.
 * 글은 운영진이 관리자 페이지에서 쓴다. 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장).
 */

export const NEWS_TOP = {
  title: '소식',
  lead: '공지와 세션, 행사 소식을 알려 드립니다.',
} as const

/** 가장 가까운 일정 하나를 크게 */
export const NEWS_NEXT = {
  title: '다음 일정',
  schedule: '{gen}기 일정 모두 보기',
} as const

export const NEWS_LIST = {
  category: '분류',
  all: '전체',
  notices: '공지',
  allNotices: '공지 {n}개 모두 보기',
  /** 전체 탭에서 세션과 행사를 함께 부르는 말 */
  events: '세션과 행사',
  soon: '다가오는 {kind}',
  past: '지난 {kind}',
  others: '다른 소식',
  more: '{month} 소식 더 보기',
  posted: '{day} 게시',
} as const

export const NEWS_EMPTY = {
  all: '아직 소식이 없습니다',
  one: '아직 {kind} 글이 없습니다',
  body: '소식이 올라오면 여기에 표시됩니다.',
  back: '전체 소식 보기',
} as const

export const NEWS_LOAD = {
  loading: '소식을 불러오는 중입니다.',
  failed: { title: '소식을 불러오지 못했습니다', body: '잠시 후 다시 시도해 주세요.', retry: '다시 불러오기' },
  offline: { title: '인터넷 연결을 확인해 주세요', body: '연결되면 자동으로 다시 불러옵니다.' },
  /** 지웠거나 없는 글 */
  gone: { title: ['소식을 찾을', '수 없습니다'], body: ['삭제되었거나 주소가 바뀐 글입니다.'] },
  back: '소식으로 돌아가기',
} as const

export const NEWS_POST = {
  back: '소식',
  by: '{author}, {day} 게시',
  edited: '수정됨',
  when: '일시',
  others: '다른 소식',
  next: '다음 소식',
  prev: '이전 소식',
} as const
