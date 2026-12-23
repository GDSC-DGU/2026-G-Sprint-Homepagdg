/**
 * 사이트 공통 문구와 링크. 실제 주소가 정해지면 여기만 바꾼다.
 * 확인되지 않은 정보는 넣지 않는다. 값이 null 이면 화면에서 그 줄을 숨긴다.
 */
export const SITE = {
  shortName: 'GDGoC DGU',
  fullName: 'Google Developer Groups on Campus Dongguk University',
  generation: '4기',
  generationYears: '2026~27',
  /** 첫 화면 h1 아래 한 줄 (챕터 About: 'regardless of their major or year') */
  pitch: '동국대학교 Google Developer Groups on Campus 4기(2026~27)입니다. 전공과 학년에 상관없이 함께합니다.',
  links: {
    /** 인스타그램 프로필에서 확인 (2026-10-15) */
    instagram: 'https://www.instagram.com/gdg.donggukuniv/',
    instagramHandle: '@gdg.donggukuniv',
    linktree: 'https://linktr.ee/GDGoC_DGU',
    email: null as string | null,
    linkedin: null as string | null,
    github: null as string | null,
    /** 꼬리말 '채널 바로가기' 아이콘. 주소가 확인되면 넣는다 (null 이면 아이콘을 숨긴다) */
    /** 4기 Organizer 확인 (2026-11-01) */
    youtube: 'https://www.youtube.com/@GDGoCDGU' as string | null,
    discord: null as string | null,
  },
  /** 꼬리말 주소 (4기 Organizer 시안, 2026-11-01) */
  address: '서울시 중구 필동로1길 30 동국대학교 필동관 1층',
} as const

/** 소개 장소(광장 깃발)의 미리보기 세 줄. 확인된 사실만 (4기 운영 계획 · 일정) */
export const ABOUT_FACTS = [
  { id: 'sessions', label: '정기 세션', title: '화요일 파트별 실습' },
  { id: 'sprint', label: 'G-Sprint', title: '5팀 27명, 01.22 데모데이' },
  { id: 'joint', label: '연합 행사', title: '동홍동락, Dev Conference' },
] as const

/** 지난 모집에서 확인된 사실 (인스타그램 4기 모집 게시물 · Linktree 4기 지원서 기준). 5기 일정이 아니다 */
export const RECRUIT_FACTS = [
  { id: 'when', label: '지난 모집', body: '4기는 8월에 코어 멤버, 9월 초에 마케팅 코어와 일반 멤버를 모집했습니다.' },
  { id: 'session', label: '정기 세션', body: '4기는 매주 화요일 저녁 6시에 모입니다.' },
  { id: 'next', label: '5기 모집', body: '일정이 정해지면 이 페이지와 인스타그램에 공지합니다.' },
] as const

/**
 * 4기 G-Sprint 일정 (확정).
 * 발제 · 팀 구성은 팀 계획, 10.13 은 공개 행사 'G-Sprint Kickoff: Team Meetings' (events.json 4th-sprint-kickoff) 와 같은 날이다.
 * 개발은 결과물 제출 마감(2027.01.08)까지. 데모데이가 미뤄지면서 마감도 늘었다.
 * 데모데이는 12.29 에서 2027.01.22 홈커밍으로 미뤄졌다. 선배 기수가 평가한다 (4기 Organizer 2026-12-22).
 */
export const SPRINT = {
  title: 'G-Sprint',
  demoDay: '2027-01-22',
  steps: [
    { label: '발제', when: '09.22', date: '2026-09-22' },
    { label: '팀 구성', when: '10.06', date: '2026-10-06' },
    { label: '킥오프', when: '10.13', date: '2026-10-13' },
    { label: '중간 발표', when: '10.27', date: '2026-10-27' },
    { label: '개발', when: '11.03~01.08', date: '2026-11-03', endDate: '2027-01-08' },
    { label: '데모데이', when: '01.22', date: '2027-01-22', note: '홈커밍' },
  ],
} as const

/**
 * 팀 내부 기획 메모(들어갈 기능, 정할 것, 와이어프레임 번호)를 화면에 보일지.
 * 외부 방문자에게는 숨기고, 개발 중(npm run dev)이거나 VITE_SHOW_PLAN=true 일 때만 보인다.
 */
export const SHOW_PLAN = import.meta.env.DEV || import.meta.env.VITE_SHOW_PLAN === 'true'

/**
 * 지원하기 · 지원서의 '개발' 버튼 (모집 중 ↔ 모집 기간 아님 화면 바꿔 보기, ?preview=).
 * npm run dev 와 Vercel PR 미리보기에서만 보인다 (실제 배포 · staging 에서는 숨김). 팀 검토용.
 */
export const DEV_SWITCH = import.meta.env.DEV || import.meta.env.VITE_DEV_SWITCH === 'true'

/**
 * 프로토타입 보기: 팀원 찾기 게시판을 운영 중인 것처럼 보여 준다 (4기 Organizer 결정 2026-11: 팀원에게 보여 줄 프로토타입).
 * 켜면 '예시 화면' 안내 · 메뉴의 '준비 중' 표시 · 머리의 공사 중 간판이 빠지고, 지도 미리보기에 최근 글이 나온다.
 * 기본으로 켜져 있다 (Vercel 배포 포함, 4기 Organizer 결정 2026-11-03). 끄려면 빌드 환경 변수 VITE_PROTOTYPE=false
 * → 게시판 · 관리자에 '예시 화면' 안내가 다시 붙는다. 백엔드가 붙으면 이 값 대신 실제 데이터가 그 자리를 채운다.
 */
/**
 * 사이트 안 지원서(/recruits/apply)로 실제 지원을 받는지. 환경변수 VITE_APPLY_FORM=live 일 때만 켠다.
 * 코드에 박지 않고 환경변수로 둔 까닭: Vercel Preview(dev.gdgoc-dgu.com, dev 백엔드)에서 먼저 켜고,
 * Production 은 운영 백엔드가 배포된 뒤에 따로 켜기 위해서다 (2026-12-11).
 * false 인 동안 /recruits/apply 는 '예시 지원서'(제출해도 접수되지 않음)이고, 사이트의 '지원서 쓰기' 버튼은 그리로 가지 않는다.
 * true 면 머리말 · 홈 · 지원 안내의 모집 상태도 recruiting.json 날짜 대신 서버의 현재 모집(API-RCT-001)을 따르고,
 * 모집 중일 때 '지원서 쓰기'가 사이트 안 지원서로 간다 (recruiting.json 의 applyUrl 은 쓰지 않음. hooks/useRecruitStatus.ts).
 */
export const applyFormLiveFrom = (env: { VITE_APPLY_FORM?: string }): boolean => env.VITE_APPLY_FORM === 'live'
export const APPLY_FORM_LIVE = applyFormLiveFrom(import.meta.env)

export const PROTOTYPE = import.meta.env.DEV || import.meta.env.VITE_PROTOTYPE !== 'false'
