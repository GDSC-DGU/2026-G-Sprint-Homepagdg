/**
 * 멤버가 직접 한 말 한 줄. 지원하기 페이지 '멤버 회고'(features/pages/recruits/Voices.tsx)에 싣는다. 비어 있으면 섹션이 생기지 않는다.
 *
 * 모양 (한 사람 = 한 줄):
 * {
 *   id: 'kim-backend-4',          // 바뀌지 않는 이름
 *   quote: '…',                   // 그 사람이 쓴 말 그대로, 120자 안팎. 말투를 고쳐 쓰지 않는다
 *   name: '김○○',                 // 화면에 쓸 이름 (본인이 고른 표기: 실명 · 성만 · 이니셜)
 *   part: 'Backend',              // Frontend · Backend · AI/ML · Product Design · 코어 …
 *   generation: 4,                // 활동한 기수 (확인 전이면 빼 둔다)
 *   consent: { date: '2026-11-03', by: '4기 Organizer 이도윤' },  // 홈 공개 동의를 받은 날 · 받은 사람
 * }
 * consent 가 없거나 quote 가 비어 있으면 화면에 싣지 않는다 (지어낸 후기 금지, docs/DESIGN.md 1 · 10장).
 */
export interface Voice {
  id: string
  /** 카드 맨 위 굵은 한 줄: 그 사람이 한 말에서 고른 핵심 문장 */
  headline?: string
  quote: string
  name: string
  part: string
  /** 활동한 기수. 확인되지 않았으면 비워 둔다 (화면에서 기수 표시를 빼고 파트만) */
  generation?: number
  consent: { date: string; by: string }
}

/**
 * 지난 기수 회고 (Notion GDG > Retrospective > 회고 DB 의 'Liked · Learned' 칸).
 * 본인이 쓴 문장을 골라 원문 그대로 옮겼다. 끝맺음(~다 · ~습니다)과 말투는 쓴 사람 그대로 두고, 오타 · 띄어쓰기만 고쳤다
 * (AI 티 점검 2026-11-05: 열 명의 끝맺음을 ~습니다로 맞추면 한 사람이 쓴 글처럼 읽힌다). 다른 기수 이야기가 든 문장은 고르지 않았다.
 * headline 은 같은 사람의 회고에서 고른 한 문장. 아홉 사람을 3 × 3 으로 싣기 때문에 headline 이 없는 회고는 넣지 않는다
 * (4기 Organizer 2026-11-06: 굵은 한 줄이 없는 카드 하나가 튄다 → 김규리 님 회고를 뺐다).
 * 공개 동의: 4기 Organizer 이도윤이 회고 작성자 전원에게 확인 (2026-11-01).
 * 기수: 활동한 기수는 4기 Organizer 이도윤이 확인 (2026-12-14).
 */
const RETRO_CONSENT = { date: '2026-11-01', by: '4기 Organizer 이도윤 (회고 작성자 전원 공개 동의)' } as const

export const voices: readonly Voice[] = [
  {
    id: 'retro-park-subin',
    name: '박수빈',
    part: 'AI/ML',
    generation: 1,
    headline: '다양한 분야의 실력자분들과 함께하며 열정과 지식 부분에서 많이 배웠던 것 같습니다.',
    quote: '제가 접해 보지 못했던 분야에 대해 세미나를 들으며 지식을 넓힐 수 있었고, 다른 전공의 다른 분야 사람들과 친해질 수 있어 좋았습니다.',
    consent: RETRO_CONSENT,
  },
  {
    id: 'retro-jeong-yuhyeon',
    name: '정유현',
    part: 'Community',
    generation: 3,
    headline: '열심히 하는 사람들이 많아서 나도 긍정적인 영향을 많이 받았던 것 같다.',
    quote: '선배들을 만나 이야기도 많이 듣고 배울 기회가 많았다는 점이 좋다. 공부하는 방법과 앞으로의 진로에 대해 고민하는 자세를 배운 거 같다.',
    consent: RETRO_CONSENT,
  },
  {
    id: 'retro-lee-dayeon',
    name: '이다연',
    part: 'Marketing',
    generation: 2,
    headline: '동아리에 뛰어난 멋있는 선배님들이 많아서 진로 관련 정보나 인사이트를 얻을 수 있었다.',
    quote: 'Marketing manager를 지원할 때 Figma를 거의 처음 다루는 거나 마찬가지였는데, 카드뉴스, 포스터, 굿즈, 웹사이트를 직접 만들어 보며 디자인 툴을 익히게 되었다.',
    consent: RETRO_CONSENT,
  },
  {
    id: 'retro-jo-wonjun',
    name: '조원준',
    part: 'Backend',
    generation: 2,
    headline: '오픈 세미나를 연사자로서 발표해 볼 수 있었던 점.',
    quote: '다른 사람들의 세미나를 들을 수 있었던 점. 뒤풀이 참여도가 생각보다 높았던 점. 재밌었다. 사람들이 너무 착하고 좋은 사람들인 것 같다. 다들 열심히 몸 갈아 가며 사는 듯하다. 나 또한 동기부여가 많이 되었다.',
    consent: RETRO_CONSENT,
  },
  {
    id: 'retro-lee-ganguk',
    name: '이강욱',
    part: 'AI/ML',
    generation: 3,
    headline: '한 분야밖에 몰랐었는데 더 다양한 분야를 알게 되었다.',
    quote: '속한 파트인 AI/ML에 똑똑하신 분들이 많아서 CV/NLP 등 분야를 가리지 않고 다양하게 지식을 배울 수 있었다. 대학원에 진학하고 싶었었는데 도움을 많이 받았다.',
    consent: RETRO_CONSENT,
  },
  {
    id: 'retro-hong-gyujin',
    name: '홍규진',
    part: 'Frontend',
    generation: 1,
    headline: '단순 코딩뿐만 아니라, 네트워킹이 정말 필요하구나 하는 생각을 하게 됐습니다.',
    quote: '다른 대학이나 선배님들뿐만 아니라 같은 기수의 대단하신 분들에게 배움을 쉽게 요청하고, 빠르게 배울 수 있어서 좋았다. 외면했던 다른 파트의 CS 지식이나 AI 파트의 지식도 배울 수 있었던 점이 좋았다.',
    consent: RETRO_CONSENT,
  },
  {
    id: 'retro-eom-taewoo',
    name: '엄태우',
    part: 'AI/ML',
    generation: 2,
    headline: '단순한 정보 공유를 떠나서 한 단계 성장할 수 있는 기회를 자주 만날 수 있었다.',
    quote: '각 분야를 진심으로 공부하는 여러 사람들을 만날 수 있었다. 효과적으로 정보를 전달하는 방법을 배울 수 있었다.',
    consent: RETRO_CONSENT,
  },
  {
    id: 'retro-min-janggyu',
    name: '민장규',
    part: 'Backend',
    generation: 3,
    headline: '개발 이야기할 때 너무 재미있고 얻어 가는 게 엄청 많았습니다.',
    quote: 'GDG 멤버들과 2번의 대회를 나갔는데 좋은 추억을 쌓아서 좋았습니다. 매주 다른 파트 사람들의 세미나를 들으면서 다양한 지식을 얻을 수 있는 기회가 좋았다.',
    consent: RETRO_CONSENT,
  },
  {
    id: 'retro-kim-subin',
    name: '김수빈',
    part: 'Frontend',
    generation: 2,
    headline: '한 분야에 한정되지 않고 다양한 파트를 접할 수 있었다.',
    quote: '아직 스스로를 개발자라고 칭하기 부끄럽지만, 개발자로서 다른 사람들이 어떤 기술에 집중하고 어떻게 공부하고 있는지, 혹은 본인의 진로를 어떻게 개척해 나가는지에 대해서 배울 수 있었고, 이를 바탕으로 나는 어떻게 해야 할지 깊게 고민할 수 있었다.',
    consent: RETRO_CONSENT,
  },
]
