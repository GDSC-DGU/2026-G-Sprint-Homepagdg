/**
 * 초대 링크로 Google 계정을 연결하는 화면(/invite) 문구 (P-COM-006 · 007, F-AUTH-003). 비활성화된 계정은 login.ts 의 문구를 같이 쓴다.
 * 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장).
 */

export const INVITE = {
  pageTitle: '계정 연결',
  title: ['Google 계정을', '연결해 주세요'],
  lead: ['앞으로 홈페이지에 로그인할 때', '사용할 계정입니다.'],
  who: { name: '이름', studentId: '학번' },
  any: '학교 계정이 아니어도 연결할 수 있습니다.',
  /** 앞 문장 · 링크 · 뒤에 붙는 말 */
  privacy: { before: '연결한 Google 계정 정보는', link: '개인정보 처리방침', after: '에 따라 처리합니다.' },
  wrong: { title: '이름이나 학번이 다르다면', body: '계정을 연결하지 말고 아래 주소로 알려 주세요.' },
  /** 이미 다른 회원에게 연결된 Google 계정을 골랐을 때. ask 는 이메일 주소의 앞뒤 */
  used: { text: ['이미 다른 멤버가 연결한 Google 계정입니다.', '다른 계정을 선택해 주세요.'], ask: ['본인 계정이 맞다면', '주소로 알려 주세요.'] },
  busy: '계정을 연결하는 중입니다.',
  /** 새로 고침하면 초대 정보가 사라지므로 메일의 링크를 다시 누르게 한다 */
  buttonFailed: 'Google 버튼을 불러오지 못했습니다. 초대 메일의 링크를 다시 눌러 주세요.',
} as const

export const INVITE_STATES = {
  checking: { title: ['초대 링크를', '확인하는 중입니다'], lead: ['잠시만 기다려 주세요.'] },
  /** 인터넷이나 서버 문제로 확인하지 못했을 때 */
  failed: { title: ['초대 링크를', '확인하지 못했습니다'], lead: ['인터넷 연결을 확인하고', '다시 시도해 주세요.'], retry: '다시 확인하기' },
  /** 링크 없이 들어왔거나 새로 고침했을 때 */
  missing: { title: ['초대 메일의 링크를', '눌러 주세요'], lead: ['이 화면은 초대 메일의 링크로만 열 수 있습니다.', '새로 고침했다면 링크를 한 번 더 눌러 주세요.'], login: '로그인하러 가기', home: '홈으로 가기' },
  unavailable: {
    title: ['사용할 수 없는', '초대 링크입니다'],
    lead: ['받은 지 72시간이 지났거나 이미 사용한 링크입니다.', '운영진에게 새 링크를 요청해 주세요.'],
    mail: '이메일로 새 링크 요청하기',
    /** 메일 제목과 본문의 처음 (누구의 링크인지 운영진이 바로 알게) */
    subject: 'GDGoC DGU 초대 링크 재발송 요청',
    draft: '이름: \n학번: ',
    login: '이미 연결했다면 로그인하기',
  },
  /** title 의 {name} 은 연결한 사람 이름 */
  done: { title: ['{name}님,', '환영합니다'], lead: ['Google 계정을 연결하고 로그인했습니다.', '다음부터는 같은 계정으로 로그인해 주세요.'], home: '홈으로 가기', teams: '팀원 찾기 둘러보기', account: '연결한 계정' },
} as const

/** 이메일 버튼 아래. 가운데에 주소가 들어간다 */
export const INVITE_MAIL_HELP = ['메일 앱이 열리지 않으면', '주소로 보내 주세요.'] as const

/** 앱 안 브라우저: 로그인 안내(LOGIN_IN_APP)에서 제목과 마지막 순서만 바꾼다 */
export const INVITE_IN_APP = {
  title: ['다른 브라우저에서', '연결해 주세요'],
  lastStep: '주소창에 붙여 넣고 계정을 연결합니다.',
} as const

/** 백엔드 없이 보는 화면 (VITE_AUTH=example) · 개발 화면의 '개발' 상자 */
export const INVITE_EXAMPLE = {
  button: '예시 계정으로 연결하기',
  note: '예시 화면입니다. 실제 Google 계정은 연결되지 않습니다.',
} as const
