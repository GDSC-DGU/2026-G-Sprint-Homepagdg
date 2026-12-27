/**
 * 지원하기(/recruits) 문구 (2026-12-23 새 디자인. 뼈대와 인재상 이름은 4기 FE 박정은 안).
 * {gen} = 모집하는 기수, {last} = 지난 모집 기수, {end} = 마감 '3월 5일(금) 23:59' (시각은 서버 모집만 안다), {start} · {days} · {n} 같은 값은 화면에서 자료로 채운다.
 * 날짜를 여기에 적지 않는다: 모집 날짜는 recruiting.json(사이트 안 지원서를 쓰면 서버)이 정한다.
 * 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장).
 */
import type { PhotoCrop } from './home'

/** 모집 상태에 따라 바뀌는 첫 화면. 상태는 features/pages/recruits/status.ts 가 고른다. checking = 서버에 묻는 중 */
export type HeroState = 'checking' | 'unscheduled' | 'soon' | 'open' | 'lastDay' | 'ended'

export const RECRUIT_HERO = {
  intro: '동국대학교 개발 동아리 GDGoC DGU입니다.',
  title: {
    checking: ['같이 만들고 배울', '{gen}기 지원 안내'],
    unscheduled: ['같이 만들고 배울', '{gen}기를 기다립니다'],
    soon: ['{gen}기 모집을', '{start}에 시작합니다'],
    open: ['같이 만들고 배울', '{gen}기를 모집합니다'],
    lastDay: ['{gen}기 모집을', '오늘 마감합니다'],
    ended: ['{gen}기 모집을', '마감했습니다'],
  } satisfies Record<HeroState, readonly [string, string]>,
  lines: {
    checking: ['모집 일정을 확인하고 있습니다.', '잠시만 기다려 주세요.'],
    unscheduled: ['{gen}기 모집은 아직 시작하지 않았습니다.', '일정이 정해지면 인스타그램으로 알려 드립니다.'],
    soon: ['{end}까지 지원서를 받습니다.', '지원서 질문은 모집을 시작할 때 공개합니다.'],
    open: ['{end}까지 지원할 수 있습니다.', '마감까지 {days}일 남았습니다.'],
    lastDay: ['{today}까지 제출한 지원서만 접수됩니다.', '작성하던 지원서가 있다면 이어서 작성해 주세요.'],
    ended: ['지원해 주셔서 감사합니다.', '서류 결과는 지원서에 입력한 이메일로 안내합니다.'],
  } satisfies Record<HeroState, readonly [string, string]>,
  /** 날짜를 모르거나 사이트 안 지원서가 아닐 때 대신 쓰는 줄 */
  openNoDeadline: '지금 지원할 수 있습니다.',
  soonNoDeadline: '지원서는 이 페이지에서 받습니다.',
  endedOutside: '결과와 다음 소식은 인스타그램에 올립니다.',
  noForm: '지원 방법은 인스타그램 모집 공지에 있습니다.',
  photo: { photo: '2023-11-24-part-seminar', pos: '48% 90%', posPhone: '73% 90%', zoom: 1.15, zoomPhone: 1.53 } satisfies PhotoCrop,
} as const

export const RECRUIT_ACTIONS = {
  apply: '지원서 작성하기',
  channel: '인스타그램에서 소식 받기',
  notice: '인스타그램에서 공지 보기',
  /** 폰 아래 고정 줄 */
  bar: '{end} 마감',
  barNoDeadline: '모집 중',
} as const

/** 지원 안내: 이름 | 값과 한 줄. 정기 세션과 활동 기간은 4기 지원서 기준 (faq.json 'when-sessions'). 새 기수를 모집한 뒤에는 고친다 */
export const RECRUIT_GUIDE = {
  title: '전공과 학년은 상관없습니다',
  who: { label: '지원 대상', value: '동국대학교 서울캠퍼스 재학생, 휴학생, 수료생', note: '비전공자와 1학년도 환영합니다.' },
  period: { label: '모집 기간', soon: '{start}에 시작합니다.', open: '{end}에 마감합니다.', ended: '지원서 접수를 마쳤습니다.' },
  process: { label: '모집 과정', value: '서류, 면접, 최종 결과', link: '모집 과정 보기' },
  sessions: { label: '정기 세션', value: '매주 화요일 18:00', note: '지원하기 전에 이 시간에 참석할 수 있는지 확인해 주세요.' },
  term: { label: '활동 기간', value: '2026년 9월~2027년 7월 (4기 기준)', open: '{gen}기 활동 기간은 달라질 수 있습니다.', closed: '지난 기수도 9월에 시작해 이듬해 7월까지 활동했습니다.' },
  how: { label: '지원 방법', value: '온라인 지원서', open: '로그인하지 않고 작성할 수 있습니다.', outside: '버튼을 누르면 지원서가 새 창에서 열립니다.', ended: '모집 기간에만 작성할 수 있습니다.', closed: '모집을 시작하면 이 페이지에서 작성할 수 있습니다.' },
  lastTime: { label: '지난 모집', value: '{last}기 일반 멤버 {span}', link: '지난 모집 일정 보기' },
} as const

/** 인재상. 이름은 4기 FE 박정은 제안 */
export const RECRUIT_VALUES = {
  title: ['이런 사람과', '함께 성장하고 싶습니다'],
  items: [
    { id: 'freedom', name: '자유', body: ['하고 싶은 일을 먼저 제안하고,', '정해진 답보다 나만의 방식으로 풀어 갑니다.'] },
    { id: 'passion', name: '열정', body: ['만들고 싶은 것이 생기면', '끝까지 파고듭니다.'] },
    { id: 'grit', name: '끈기', body: ['한 학기 동안 팀과 함께', '서비스 하나를 꾸준히 다듬어 갑니다.'] },
  ],
} as const

/**
 * 로고에서 보일 부분. box = [왼쪽, 위, 오른쪽, 아래] (원본 픽셀): 작은 부제와 빈 가장자리를 잘라 보이는 크기를 맞춘다.
 * width 는 넓은 화면에서 그릴 폭(px, 폰은 0.7배). from 이 cover 면 로고 파일이 없어 표지 속 앱 아이콘을 쓴다.
 */
export interface LogoCrop {
  box: readonly [number, number, number, number]
  width: number
  radius?: number
  from?: 'cover'
}

export interface PartExample {
  /** content/projects.json 의 id */
  project: string
  line: string
  logo: LogoCrop
}

export interface PartText {
  id: 'frontend' | 'backend' | 'ai' | 'design'
  name: string
  role: string
  examples: readonly PartExample[]
}

export const RECRUIT_PARTS = {
  title: '{last}기는 네 파트로 활동합니다',
  sub: ['코어 멤버가 파트 세션을 이끕니다.', '로고는 그 파트의 기술로 만든 지난 프로젝트입니다.'],
  items: [
    {
      id: 'frontend',
      name: 'Frontend',
      role: '사용자가 보고 조작하는 화면을 만듭니다.',
      examples: [
        { project: 'agriguard', line: '작물 질병 진단', logo: { box: [0, 0, 361, 401], width: 58 } },
        { project: 'ifu', line: '쉬운 말 챗봇', logo: { box: [140, 0, 454, 257], width: 72 } },
        { project: 'yakjosim', line: '약 조합 확인', logo: { box: [55, 389, 151, 485], width: 60, radius: 14, from: 'cover' } },
      ],
    },
    {
      id: 'backend',
      name: 'Backend',
      role: '서비스의 API와 데이터베이스, 서버를 만듭니다.',
      examples: [
        { project: 'earlips', line: '발음 연습', logo: { box: [0, 0, 468, 480], width: 62 } },
        { project: 'inglo', line: 'SDGs 뉴스', logo: { box: [191, 0, 491, 118], width: 104 } },
        { project: 'wave', line: '분쟁 지역 소식', logo: { box: [22, 0, 204, 57], width: 118 } },
      ],
    },
    {
      id: 'ai',
      name: 'AI/ML',
      role: '모델을 다루고 서비스에 AI 기능을 더합니다.',
      examples: [
        { project: 'clarity', line: '사진 정리', logo: { box: [0, 0, 480, 480], width: 60 } },
        { project: 'tigo', line: '여행 챗봇', logo: { box: [1, 0, 427, 480], width: 58 } },
        { project: 'bravication', line: '여행 미션 앱', logo: { box: [29, 38, 640, 164], width: 146 } },
      ],
    },
    { id: 'design', name: 'Product Design', role: '사용자 흐름과 화면을 설계합니다.', examples: [] },
  ] satisfies readonly PartText[],
  /** 지난 프로젝트가 없는 파트(4기에 생긴 Product Design) 자리 */
  design: { title: '디자이너도 지원할 수 있습니다', later: '{last}기 결과물은 데모데이가 끝난 뒤 아카이브에 올립니다.', ready: '{last}기 결과물은 아카이브에서 볼 수 있습니다.' },
} as const

/** 활동 여섯 가지 (이름 | 두 줄) */
export const RECRUIT_ACTIVITIES = {
  title: '이런 활동을 합니다',
  photo: { photo: '2024-05-16-open-seminar-talk', pos: '24% 60%', posPhone: '20% 72%' } satisfies PhotoCrop,
  items: [
    { id: 'sessions', name: '정기 세션', body: ['매주 화요일 18:00에 파트별로 모여', '같은 문제를 풀고 서로의 풀이를 비교합니다.'] },
    { id: 'sprint', name: 'G-Sprint', body: ['한 학기 동안 팀을 이뤄', '아이디어부터 배포까지 서비스 하나를 완성합니다.'] },
    { id: 'demo', name: '데모데이', body: ['완성한 서비스를 시연합니다.', '{last}기는 {demo}에 {when}.'] },
    { id: 'seminars', name: '멤버 세미나', body: ['멤버가 주제를 정해 발표합니다.', '{seminarGen}기까지 {seminars}번 발표했습니다.'] },
    { id: 'solution-challenge', name: 'Solution Challenge', body: ['Google이 여는 대학생 개발 대회입니다.', '1기부터 3기까지 해마다 참가했습니다.'] },
    { id: 'joint', name: '연합 행사', body: ['홍익대 챕터와 동홍동락을,', '교내 동아리와 Dev Conference를 열었습니다.'] },
  ],
  /** 데모데이가 앞이면 before, 지났으면 after */
  demo: { before: '엽니다', after: '열었습니다' },
} as const

/**
 * 멤버 후기: 회고(content/story.ts voices)를 세 가지로 묶는다.
 * line 은 접었을 때 보이는 한 문장이고, 그 사람의 회고에 있는 문장 그대로다 (content.test.ts 가 확인한다).
 */
export const RECRUIT_VOICES = {
  title: '먼저 활동한 멤버들의 후기',
  sub: '{from}기부터 {to}기까지 멤버 {n}명이 쓴 회고에서 옮겼습니다.',
  groups: [
    {
      title: ['직접 발표하고', '만듭니다'],
      items: [
        { id: 'retro-jo-wonjun', line: '오픈 세미나를 연사자로서 발표해 볼 수 있었던 점.' },
        { id: 'retro-lee-dayeon', line: 'Marketing manager를 지원할 때 Figma를 거의 처음 다루는 거나 마찬가지였는데, 카드뉴스, 포스터, 굿즈, 웹사이트를 직접 만들어 보며 디자인 툴을 익히게 되었다.' },
        { id: 'retro-min-janggyu', line: 'GDG 멤버들과 2번의 대회를 나갔는데 좋은 추억을 쌓아서 좋았습니다.' },
      ],
    },
    {
      title: ['다른 분야까지', '배웁니다'],
      items: [
        { id: 'retro-lee-ganguk', line: '한 분야밖에 몰랐었는데 더 다양한 분야를 알게 되었다.' },
        { id: 'retro-park-subin', line: '제가 접해 보지 못했던 분야에 대해 세미나를 들으며 지식을 넓힐 수 있었고, 다른 전공의 다른 분야 사람들과 친해질 수 있어 좋았습니다.' },
        { id: 'retro-kim-subin', line: '한 분야에 한정되지 않고 다양한 파트를 접할 수 있었다.' },
      ],
    },
    {
      title: ['열심히 하는', '사람을 만납니다'],
      items: [
        { id: 'retro-jeong-yuhyeon', line: '열심히 하는 사람들이 많아서 나도 긍정적인 영향을 많이 받았던 것 같다.' },
        { id: 'retro-hong-gyujin', line: '다른 대학이나 선배님들뿐만 아니라 같은 기수의 대단하신 분들에게 배움을 쉽게 요청하고, 빠르게 배울 수 있어서 좋았다.' },
        { id: 'retro-eom-taewoo', line: '각 분야를 진심으로 공부하는 여러 사람들을 만날 수 있었다.' },
      ],
    },
  ],
  more: '{n}명의 후기 모두 보기',
  less: '후기 접기',
} as const

/** 모집 중에는 이번 과정, 아니면 지난 모집 일정(recruiting.json history) */
export const RECRUIT_PROCESS = {
  last: { title: '{last}기는 이렇게 모집했습니다', sub: ['지난 모집 일정입니다.', '{gen}기 일정은 달라질 수 있습니다.'] },
  open: {
    title: ['지원서 제출부터', '결과 안내까지'],
    steps: [
      { name: '지원서 접수', when: '{span}', body: ['기본 정보를 입력하고 질문에 답합니다.'] },
      { name: '서류 결과 안내', when: '접수 마감 후', body: ['운영진이 지원서를 읽고 합격 여부를 결정합니다. AI 채점 점수는 참고만 합니다.', '결과는 모든 지원자에게 이메일로 알려 드립니다.'] },
      { name: '면접', when: '서류 합격자', body: ['면접 일시와 장소를 이메일로 안내합니다.'] },
      { name: '최종 결과 안내', when: '면접 후', body: ['합격하면 홈페이지 초대 메일도 함께 보내 드립니다.'] },
    ],
  },
} as const

/** 자주 묻는 질문. 답은 faq.json 이고, 모집 일정이 정해지면 아래 답으로 바꾼다 */
export const RECRUIT_FAQ = {
  title: '자주 묻는 질문',
  groups: { apply: '지원', activity: '활동' },
  /** 모집은 언제 하나요? */
  when: { soon: '{gen}기는 {long}까지 지원서를 받습니다.', open: '{gen}기는 {long}까지 지원서를 받습니다.', ended: '{gen}기 모집은 마감했습니다. 다음 모집 소식은 인스타그램에 공지합니다.' },
  open: {
    who: '네. 동국대학교 서울캠퍼스 재학생, 휴학생, 수료생이면 전공과 학년에 상관없이 지원할 수 있습니다.',
    'how-to-apply':
      "이 페이지의 '지원서 작성하기' 버튼을 눌러 지원합니다. 로그인하지 않아도 되고, 작성하던 내용은 이 브라우저에 임시로 저장됩니다. 제출한 뒤에는 직접 수정할 수 없으니, 수정이 필요하면 이메일로 문의해 주세요.",
    outside: "이 페이지의 '지원서 작성하기' 버튼을 누르면 지원서가 새 창에서 열립니다.",
  },
  /** 사이트 안 지원서로 모집할 때만 '어떻게 지원하나요?' 다음에 */
  review: {
    id: 'review',
    q: '지원서는 어떻게 평가하나요?',
    a: '지원 동기, 협업 경험, 활동 계획을 봅니다. 운영진이 지원서를 읽고 합격 여부를 결정합니다. AI 채점 점수는 참고만 하며, 이름, 학번, 학과, 이메일, 연락처는 AI에 보내지 않습니다.',
  },
} as const

/** 마지막 권유 */
export const RECRUIT_END = {
  closed: { title: ['{gen}기 모집 소식을', '놓치지 마세요'], body: ['모집을 시작하면 인스타그램 {handle}에 공지합니다.'] },
  ended: { title: ['다음 모집 소식을', '놓치지 마세요'], body: ['다음 모집 소식은 인스타그램 {handle}에 공지합니다.'] },
  open: { title: ['지원서를', '작성해 보세요'], body: ['{end}에 마감합니다.', '작성하던 내용은 이 브라우저에 임시로 저장됩니다.'], noDeadline: '지금 지원할 수 있습니다.' },
} as const
