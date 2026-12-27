/**
 * 아카이브(/archive)와 프로젝트 상세(/archive/<id>) 문구 (2026-12-23 새 디자인).
 * {n} · {talks} · {members} 같은 값은 화면에서 저장소 자료로 센다. 문구 규칙은 content.test.ts 가 잡는다.
 */

export const ARCHIVE_TOP = {
  title: ['프로젝트 {n}개,', '세미나 발표 {talks}번'],
  lead: ['{from}기부터 {to}기까지 멤버들이', '만들고 발표한 기록입니다.'],
  views: { projects: '프로젝트', seminars: '세미나' },
} as const

export const ARCHIVE_SEMINARS = {
  all: '전체',
  search: '세미나 검색',
  placeholder: '제목, 발표자 검색',
  more: '{n}개 더 보기',
  /** 처음에 보이는 수와, 버튼을 누를 때마다 더 보이는 수 */
  first: 12,
  step: 20,
  empty: ['검색 결과가 없습니다', '검색어를 바꾸거나 다른 기수를 선택해 보세요.'],
} as const

/** 지금 기수의 팀 프로젝트. 그 기수의 프로젝트가 아카이브에 올라오면 이 구역은 사라진다 */
export const ARCHIVE_SPRINT = {
  title: {
    making: ['{gen}기 {teams} 팀이', '서비스를 만들고 있습니다'],
    made: ['{gen}기 {teams} 팀이', '서비스를 만들었습니다'],
  },
  sub: {
    making: ['{members}명이 참여하는 한 학기 팀 프로젝트, G-Sprint입니다.', '완성한 서비스는 데모데이가 끝난 뒤 여기에 올립니다.'],
    made: ['{members}명이 참여한 한 학기 팀 프로젝트, G-Sprint입니다.', '완성한 서비스를 정리해 여기에 올립니다.'],
  },
} as const

export const PROJECT_PAGE = {
  back: '아카이브',
  facts: { members: '만든 사람', stack: '사용 기술', contest: '참가 대회', program: '프로젝트', generation: '기수' },
  links: { live: '서비스 사용해 보기', demo: '시연 영상 보기', demoN: '시연 영상 {n} 보기', repo: 'GitHub에서 코드 보기', other: '{name} 보기' },
  images: '프로젝트 이미지',
  load: {
    loading: '프로젝트를 불러오는 중입니다.',
    failed: { title: '프로젝트를 불러오지 못했습니다', body: '잠시 후 다시 시도해 주세요.', retry: '다시 불러오기' },
    offline: { title: '인터넷 연결을 확인해 주세요', body: '연결되면 자동으로 다시 불러옵니다.' },
  },
  others: '{gen}기의 다른 프로젝트',
  othersAny: '다른 프로젝트',
  missing: ['프로젝트를 찾을 수 없습니다', '주소가 바뀌었거나 없는 프로젝트입니다.', '아카이브로 이동'],
} as const
