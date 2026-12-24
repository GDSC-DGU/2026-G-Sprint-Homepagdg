/**
 * 홈 문구 (2026-12-23 새 디자인: 첫 화면 · 하는 일 · 서비스 · 다가오는 일정 · 마지막 권유 다섯 구역).
 * {next} = 다음 모집 기수 (5), {n} · {date} 같은 값은 화면에서 저장소 자료로 센다.
 * 지어낸 숫자 · 인용은 쓰지 않는다 (docs/CONTENT.md 1장). 문구 규칙은 content.test.ts 가 잡는다.
 */
import type { RecruitState } from './recruitingStatus'

/** 사진 한 장을 어디에 맞춰 자를지. photo 는 content/photos.json 의 id (공개 동의가 있는 사진만) */
export interface PhotoCrop {
  photo: string
  /** object-position. 얼굴이 잘리지 않는 자리 */
  pos: string
  /** 폰에서만 다른 자리에 맞출 때 */
  posPhone?: string
  /** 조금 당겨 보기 (1 = 그대로). zoomPhone 은 폰에서만 */
  zoom?: number
  zoomPhone?: number
}

/** 1 첫 화면 사진. 넓은 화면은 4.5초마다 넘어가고 폰은 첫 장만 쓴다 */
export const HOME_PHOTOS: readonly PhotoCrop[] = [
  { photo: '2023-09-15-welcome-group', pos: '50% 62%', zoom: 1.1, zoomPhone: 1.36 },
  { photo: '2023-12-22-closing-sharing', pos: '50% 88%' },
  { photo: '2023-12-22-closing-group', pos: '50% 95%' },
]

/** 첫 화면. 로그인한 회원에게는 지원 안내 대신 팀원 찾기 */
export const HOME_HERO = {
  /** 이름 아래 한 문장 (4기 Organizer 문구 2026-11-05). 넓은 화면은 한 줄, 폰은 두 줄 */
  pitch: ['학생과 현업자 사이를 잇는', '동국대학교 개발자 커뮤니티입니다.'],
  photosLabel: 'GDGoC DGU 활동 사진',
  pause: '사진 자동 넘김 멈추기',
  play: '사진 자동 넘김 켜기',
  apply: '{next}기 지원 안내',
  applyOpen: '{next}기 지원하기',
  member: '팀원 찾기 둘러보기',
} as const

/** 활동을 골랐을 때 옆(폰은 위)에 보이는 것: 사진 · 서비스 표지 모음 · 큰 글자 */
export type ActivityStage =
  | ({ kind: 'photo' } & PhotoCrop)
  /** projects 는 content/projects.json 의 id. 두 줄로 나눠 건다 */
  | { kind: 'covers'; label: string; projects: readonly (readonly string[])[] }
  /** events 는 events.json 제목의 앞부분. 그 행사의 날짜와 장소를 자료에서 가져온다. generation 이 없으면 지금 기수 */
  | { kind: 'words'; items: readonly { title: string; body: string; events: string; generation?: number }[] }

export interface Activity {
  id: string
  title: string
  /** 한 문장에 한 줄. {n} = 지금까지 발표한 세미나 수, {gens} = 발표한 기수 ('3기까지') */
  body: readonly string[]
  action: string
  to: string
  stage: ActivityStage
}

/** 2 하는 일. 하나를 고르면 옆 그림이 바뀐다. 처음에는 첫 활동이 펼쳐져 있다 */
export const HOME_ACTIVITIES = {
  title: ['매주 모여 배우고, 한 학기에', '서비스 하나를 만듭니다'],
  sub: 'Google Developer Groups on Campus의 동국대학교 챕터입니다.',
  items: [
    {
      id: 'sessions',
      title: '정기 세션',
      body: ['매주 화요일 18:00에 모여 같은 문제를 풀고 서로의 풀이를 비교합니다.'],
      action: '다가오는 일정 보기',
      to: '/about#upcoming',
      stage: { kind: 'photo', photo: '2023-09-15-welcome-room', pos: '62% 100%', zoom: 1.12, zoomPhone: 1.45 },
    },
    {
      id: 'sprint',
      title: 'G-Sprint',
      body: ['팀을 이뤄 아이디어부터 배포까지 함께 합니다.', '완성한 서비스는 데모데이에서 시연합니다.'],
      action: '팀 프로젝트 보기',
      to: '/archive',
      stage: { kind: 'photo', photo: '2023-12-22-closing-teams', pos: '0% 50%' },
    },
    {
      id: 'seminars',
      title: '멤버 세미나',
      body: ['멤버가 주제를 정해 발표합니다.', '{gens} {n}번 발표했습니다.'],
      action: '지난 세미나 보기',
      to: '/archive?view=seminars',
      stage: { kind: 'photo', photo: '2023-12-01-camping-seminar-5', pos: '100% 60%' },
    },
    {
      id: 'solution-challenge',
      title: 'Solution Challenge',
      body: ['Google이 여는 대학생 개발 대회입니다.', '1기부터 3기까지 해마다 참가했습니다.'],
      action: '지난 서비스 보기',
      to: '/archive',
      stage: {
        kind: 'covers',
        label: '1기와 2기가 만든 서비스 표지 여섯 장',
        projects: [
          ['greenap', 'earlips', 'tigo'],
          ['circulo', 'wave', 'ifu'],
        ],
      },
    },
    {
      id: 'joint',
      title: '연합 행사',
      body: ['4기는 홍익대 챕터와 동홍동락을, 3기는 동국대 동아리 8곳과 Dev Conference를 열었습니다.'],
      action: '지난 일정 보기',
      to: '/about?days=past#upcoming',
      stage: {
        kind: 'words',
        items: [
          { title: '동홍동락', body: '홍익대 챕터와 만나는 교류 행사', events: '동홍동락' },
          { title: 'Dev Conference', body: '동국대 동아리 8곳과 함께 연 콘퍼런스', events: '동국대 Dev Conference', generation: 3 },
        ],
      },
    },
  ] satisfies readonly Activity[],
} as const

/** 3 서비스. 걸어 둘 프로젝트 네 개 (폰은 앞의 세 개). 없는 id 는 최근 프로젝트로 채운다 */
export const HOME_PROJECTS = {
  title: ['멤버들이 함께 만든', '서비스 {n}개'],
  ids: ['artrun', 'yakjosim', 'clarity', 'todai'],
  more: '프로젝트 모두 보기',
} as const

/** 4 다가오는 일정: 가까운 것부터 세 개. 매주 여는 정기 세션은 가장 가까운 하나만 */
export const HOME_SCHEDULE = {
  title: '다가오는 일정',
  limit: 3,
  more: '4기 일정 모두 보기',
  regular: '{time}에 시작합니다.',
  venue: '{venue}에서 진행합니다.',
} as const

/** 5 마지막 권유 (로그인한 회원에게는 보이지 않는다). 모집 상태에 따라 제목과 끝 문장이 바뀐다 */
export const HOME_END: {
  title: readonly [string, string]
  titleEnded: readonly [string, string]
  strong: string
  body: string
  status: Readonly<Record<RecruitState, string>>
} = {
  title: ['{next}기를', '기다립니다'],
  titleEnded: ['{next}기 모집을', '마감했습니다'],
  strong: '전공과 학년에 상관없이 지원할 수 있습니다.',
  body: '동국대학교 서울캠퍼스 재학생, 휴학생, 수료생이 대상입니다.',
  status: {
    unscheduled: '{next}기 모집 일정은 정해지면 인스타그램에 공지합니다.',
    soon: '{date}부터 지원을 받습니다.',
    open: '{date}까지 지원을 받습니다.',
    ended: '다음 모집 소식은 인스타그램에 공지합니다.',
  },
}

/** 모집 중에 다른 화면 맨 위에 나오는 한 줄 (layout/RecruitStrip). 모든 화면이 함께 받는 파일이라 recruits.ts 가 아니라 여기에 둔다 */
export const RECRUIT_STRIP = {
  open: '{gen}기 멤버를 {date}까지 모집합니다',
  openNoDeadline: '{gen}기 멤버를 모집합니다',
  lastDay: '{gen}기 모집을 오늘 마감합니다',
} as const
