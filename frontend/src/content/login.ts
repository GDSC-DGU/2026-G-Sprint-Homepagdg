/**
 * 로그인 화면(/login) 문구 (2026-12-23 새 디자인). 상황에 따라 제목과 안내가 바뀐다.
 * 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장).
 */

export const LOGIN = {
  title: ['로그인'],
  lead: ['GDGoC DGU 멤버만', '로그인할 수 있습니다.'],
  keep: '로그인 상태는 1시간 동안 유지됩니다.',
  /** 앞 문장 · 링크 · 뒤에 붙는 말 (F-COM-005 규칙 3) */
  privacy: { before: '로그인에 사용한 Google 계정 정보는', link: '개인정보 처리방침', after: '에 따라 처리합니다.' },
  first: { title: '처음 로그인한다면', body: ['초대 메일의 링크를 눌러', 'Google 계정을 먼저 연결해 주세요.'] },
  apply: { title: '지원하러 왔다면', body: ['지원서는 로그인하지 않고 작성할 수 있습니다.'], link: '지원 안내 보기' },
} as const

export const LOGIN_STATES = {
  /** 1시간이 지나 들어왔을 때 */
  expired: { title: ['다시 로그인해 주세요'], lead: ['로그인한 지 1시간이 지나', '로그아웃되었습니다.'] },
  notLinked: { title: ['연결되지 않은', '계정입니다'], lead: ['초대 메일의 링크로 먼저 연결하거나', '연결한 계정으로 로그인해 주세요.'], ask: '초대 메일을 찾을 수 없다면 문의해 주세요.' },
  inactive: { title: ['비활성화된', '계정입니다'], lead: ['활동을 마친 멤버의 계정입니다.', '다시 활동하려면 운영진에게 문의해 주세요.'], mail: '이메일로 문의하기', ask: '메일 앱이 열리지 않으면 아래 주소로 보내 주세요.', other: '다른 계정으로 로그인하기' },
  /** 글을 쓰던 탭이 연 새 탭에서 로그인을 마쳤을 때 */
  done: { title: ['로그인했습니다'], lead: ['이 탭을 닫고 작성하던 화면으로', '돌아가 주세요.'] },
} as const

export const LOGIN_GOOGLE = {
  loading: 'Google 로그인 버튼을 불러오는 중입니다.',
  /** 6초가 지나도 버튼이 안 나올 때 (처음 온 사람은 오래 걸리기도 한다) */
  slow: '버튼이 늦게 나오고 있습니다. 조금만 더 기다려 주세요.',
  busy: '로그인하는 중입니다.',
  failed: ['Google 로그인 버튼을 불러오지 못했습니다.', '인터넷 연결을 확인하고 다시 시도해 주세요.'],
  retry: '버튼 다시 불러오기',
  preview: 'PR 미리보기 주소에서는 Google 로그인을 사용할 수 없습니다. dev.gdgoc-dgu.com에서 확인해 주세요.',
  noClient: 'Google 로그인 설정이 아직 없습니다. 운영진에게 알려 주세요.',
  rejected: 'Google 계정을 확인하지 못했습니다. 다시 로그인해 주세요.',
} as const

/** 백엔드 없이 보는 화면 (VITE_AUTH=example) */
export const LOGIN_EXAMPLE = {
  note: '예시 화면입니다. Google 계정 대신 예시 계정으로 로그인합니다.',
} as const

/** 카카오톡 · 인스타그램 같은 앱 안에서 열었을 때 (P-COM-011): Google 이 로그인을 막는다 */
export const LOGIN_IN_APP = {
  title: ['다른 브라우저에서', '로그인해 주세요'],
  lead: ['카카오톡이나 인스타그램 안에서는', 'Google 로그인을 사용할 수 없습니다.'],
  open: '브라우저로 열기',
  copy: '주소 복사하기',
  copied: '주소를 복사했습니다',
  copyFailed: '주소를 복사하지 못했습니다. 아래 주소를 길게 눌러 복사해 주세요.',
  opened: '열리지 않으면 주소를 복사해 Chrome이나 Safari에 붙여 넣어 주세요.',
  steps: { title: '버튼이 동작하지 않는다면', titleCopy: '이렇게 로그인하세요', items: ['주소를 복사합니다.', 'Chrome이나 Safari를 엽니다.', '주소창에 붙여 넣고 로그인합니다.'] },
} as const
