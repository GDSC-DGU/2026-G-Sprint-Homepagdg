/**
 * 소개(/about) 문구 (2026-12-23 새 디자인: 첫 화면 · 지금 기수와 일정 · 숫자와 지난 기수 · 마지막 권유 네 구역).
 * {n} · {teams} · {members} · {date} 같은 값은 화면에서 저장소 자료로 채운다. 손으로 적은 숫자는 쓰지 않는다.
 * 기수를 더하려면 ABOUT_GENERATIONS 맨 앞에 한 묶음을 더한다 (기간은 generations.json, 프로젝트 수는 projects.json 에서 온다).
 * 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장).
 */
import type { PhotoCrop } from './home'

/** 1 첫 화면 */
export const ABOUT_TOP = {
  /** 폰에서는 세 줄로 나뉜다 (띄어쓰기 자리에서) */
  title: ['배운 것을 서비스로 만드는', '동국대학교 개발 동아리'],
  lead: ['GDGoC DGU는 Google Developer Groups on Campus의 동국대학교 챕터입니다.', '전공과 학년에 상관없이 함께 배우고 만듭니다.'],
  photo: { photo: '2023-12-01-camping-seminar-5-hall', pos: '50% 92%', zoomPhone: 1.34 } satisfies PhotoCrop,
} as const

/** 2 지금 기수. 데모데이까지는 making, 지난 뒤에는 made, 확인된 G-Sprint 숫자가 없으면 plain */
export const ABOUT_NOW = {
  title: {
    making: ['지금 {members}명이 {teams} 팀으로', '서비스를 만들고 있습니다'],
    made: ['{members}명이 {teams} 팀으로', '서비스를 만들었습니다'],
    plain: ['{gen}기 일정'],
  },
  sub: {
    making: '{gen}기는 매주 화요일에 정기 세션을 하고, {date} 데모데이에서 시연합니다.',
    made: '{gen}기 팀들이 {date} 데모데이에서 완성한 서비스를 시연했습니다.',
    plain: '',
  },
  schedule: '{gen}기 일정',
  tabs: { next: '다가오는 일정', past: '지난 일정' },
  /** 처음에 보이는 줄 수. 더 있으면 버튼으로 편다 */
  limit: 5,
  more: '{n}개 더 보기',
  emptyNext: '새 일정은 정해지면 인스타그램에 공지합니다.',
  emptyPast: '아직 지난 일정이 없습니다.',
} as const

/** 3 숫자 셋과 지난 기수 */
export const ABOUT_RECORD = {
  title: '{year}년부터 지금까지',
  numbers: {
    seminars: { unit: '번', label: '{gen}기까지 멤버가 발표한 세미나' },
    projects: { unit: '개', label: '멤버들이 함께 만든 서비스' },
    members: { unit: '명', label: 'GDG 챕터 페이지 가입자', asOf: '({year}년 {month}월 기준)' },
  },
  challenge: '서비스 {n}개 중 {sc}개는 Solution\u00a0Challenge에 참가해 만들었습니다.',
  /** 기수마다 붙는 문장. 그 기수의 Solution Challenge 프로젝트가 있을 때만 */
  generationChallenge: 'Solution\u00a0Challenge 프로젝트\u00a0{n}개를 만들었습니다.',
} as const

export interface AboutGenerationText {
  n: number
  /** 그 기수에 있었던 일 하나 */
  title: string
  body: string
  /** 먼저 보일 프로젝트 id (content/projects.json). 넓은 화면은 앞의 두 개, 폰은 세 개까지. 없는 id 는 그 기수의 다른 프로젝트로 채운다 */
  projects: readonly string[]
  /** 그 기수의 활동 사진이 있을 때만. 넓은 화면에서는 프로젝트 자리에 이 사진 한 장을 건다 */
  photo?: PhotoCrop
}

/** 지난 기수. 최근 기수부터. 사실의 출처는 generations.json 의 source */
export const ABOUT_GENERATIONS: readonly AboutGenerationText[] = [
  { n: 3, title: 'Dev Conference 공동 주최', body: '동국대 동아리 8곳과 함께 콘퍼런스를 열었습니다.', projects: ['artrun', 'ecofont', 'todai'] },
  { n: 2, title: 'GDGoC DGU로 이름 변경', body: '홍익대, 중앙대, 건국대와 합동 세미나를 열었습니다.', projects: ['greenap', 'tigo', 'circulo'] },
  {
    n: 1,
    title: 'GDSC DGU로 시작',
    body: 'Google Developer Student Clubs라는 이름으로 활동했습니다.',
    projects: ['earlips', 'wave', 'ifu'],
    photo: { photo: '2024-05-16-open-seminar-group', pos: '50% 82%', zoomPhone: 1.24 },
  },
]

/** 4 마지막 권유 (로그인한 회원에게는 보이지 않는다) */
export const ABOUT_END = {
  title: ['다음 서비스는', '{next}기와 만듭니다'],
  body: ['동국대학교 서울캠퍼스 재학생, 휴학생, 수료생이면', '전공과 학년에 상관없이 지원할 수 있습니다.'],
} as const
