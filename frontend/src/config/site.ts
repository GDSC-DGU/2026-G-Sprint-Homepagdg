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
 * 지원하기 · 지원서의 '개발' 버튼 (모집 중 ↔ 모집 기간 아님 화면 바꿔 보기, ?preview=).
 * npm run dev 와 Vercel PR 미리보기에서만 보인다 (실제 배포 · staging 에서는 숨김). 팀 검토용.
 */
export const DEV_SWITCH = import.meta.env.DEV || import.meta.env.VITE_DEV_SWITCH === 'true'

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

/** 팀원 찾기(/teams)가 실제 게시판 API(API-BRD-001~010)를 쓰는지. VITE_TEAMS=live 일 때만. 그 밖에는 예시 글 (features/teams/data/teamsRepo.ts) */
export const TEAMS_LIVE = import.meta.env.VITE_TEAMS === 'live'
/** 소식(/news)을 보일지. 팀원 찾기와 같은 게시판 API 를 읽어 스위치도 같다. 예시 글을 만들지 않으므로, 끄면 페이지와 링크가 모두 없다 */
export const NEWS_LIVE = TEAMS_LIVE

/** 프로젝트가 실제 API(API-PRJ-001~009)를 쓰는지: 관리자 프로젝트 화면과, 거기서 공개한 것을 아카이브에 더하기. VITE_PROJECTS=live 일 때만 */
export const PROJECTS_LIVE = import.meta.env.VITE_PROJECTS === 'live'

/** 실제 게시판(팀원 찾기 · 관리자 소식)에서 첨부파일을 쓰는지. 서버에 파일을 둘 버킷이 준비된 뒤에 켠다 */
export const BOARD_FILES_LIVE = import.meta.env.VITE_BOARD_FILES === 'live'

/**
 * 프로토타입 보기: 관리자 화면을 운영 중인 것처럼 보여 준다 (4기 Organizer 결정 2026-11: 팀원에게 보여 줄 프로토타입).
 * 켜면 관리자 화면의 '예시 화면' 안내가 빠진다. 팀원 찾기의 안내는 이 값과 상관없이 예시 글인 동안 늘 보인다.
 * 기본으로 켜져 있다 (Vercel 배포 포함, 4기 Organizer 결정 2026-11-03). 끄려면 빌드 환경 변수 VITE_PROTOTYPE=false.
 * 백엔드가 붙으면 이 값 대신 실제 데이터가 그 자리를 채운다.
 */
export const PROTOTYPE = import.meta.env.DEV || import.meta.env.VITE_PROTOTYPE !== 'false'
