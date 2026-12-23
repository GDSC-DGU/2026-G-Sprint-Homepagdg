/**
 * 지원서 작성 화면(/recruits/apply) 문구 (2026-12-23 새 디자인).
 * {gen} = 모집하는 기수, {end} = 마감 '3월 5일(금) 23:59', {email} = 지원자가 적은 이메일, {mail} = 동아리 이메일, {handle} = 인스타그램 이름.
 * 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장). 오류는 '무엇을 어떻게'로 쓴다.
 * 개인정보 요약(APPLY_CONSENT)은 content/privacy.ts 의 처리방침과 내용이 같아야 한다 (F-COM-005 규칙 4).
 */
import { PRIVACY_PROCESSOR_SUMMARY } from './privacy'

export const APPLY_TOP = {
  name: 'GDGoC DGU {gen}기 지원서',
  close: '{end} 마감',
  steps: ['기본 정보', '질문', '확인'],
  stepOf: '3단계 중 {n}단계',
  saveAuto: '이 브라우저에 자동으로 저장됩니다.',
  saved: '{at}에 이 브라우저에 저장했습니다.',
  saveFailed: '이 브라우저에 저장하지 못했습니다. 제출할 때까지 창을 닫지 마세요.',
  oneDevice: '다른 기기에서는 이어서 쓸 수 없습니다.',
  resumed: '지난번에 작성한 내용을 불러왔습니다',
  wipe: '모두 지우고 새로 작성하기',
  problems: '확인이 필요한 항목이 {n}개 있습니다.',
  sample: '예시 지원서입니다. 제출해도 접수되지 않습니다.',
  sampleDates: '모집 날짜도 예시입니다.',
} as const

/** 카카오톡 · 인스타그램 같은 앱 안에서 열었을 때 */
export const APPLY_IN_APP = {
  title: '카카오톡이나 인스타그램 같은 앱 안에서 열었습니다',
  body: '여기에서 작성한 내용은 다른 브라우저에서 이어서 쓸 수 없습니다.',
  open: '브라우저로 열기',
  copy: '주소 복사하기',
  opened: '열리지 않으면 주소를 복사해 Chrome이나 Safari에 붙여 넣어 주세요.',
  copied: '주소를 복사했습니다. Chrome이나 Safari에 붙여 넣어 주세요.',
  copyFailed: '주소를 복사하지 못했습니다. 오른쪽 위 메뉴에서 다른 브라우저로 열어 주세요.',
} as const

export const APPLY_STEP1 = {
  title: '기본 정보를 입력해 주세요',
  lead: ['입력한 정보는 지원자 선발과 결과 안내에 사용합니다.', 'AI에는 보내지 않습니다.'],
  optional: '(선택)',
  hint: { studentId: '숫자 10자리를 입력해 주세요.', email: '이 주소로 서류 결과를 보내 드립니다.' },
  placeholder: { major: '예: 컴퓨터공학전공', email: 'name@example.com', phone: '010-0000-0000' },
  part: '어떤 파트에 지원하나요?',
  partLabel: '지원 파트',
} as const

export const APPLY_STEP2 = {
  title: '질문에 답해 주세요',
  url: '예: github.com/이름',
  count: '{n} / {max}자',
  problem: '{n}번 질문',
} as const

export const APPLY_STEP3 = {
  title: ['내용을 확인하고', '제출해 주세요'],
  lead: ['아직 제출하지 않았습니다.', "맨 아래 '지원서 제출하기'를 눌러야 접수됩니다."],
  info: '기본 정보',
  questions: '질문',
  edit: '수정',
  empty: '입력하지 않음',
  consent: '동의',
  noteTitle: '제출한 뒤에는 직접 수정할 수 없습니다.',
  note: ['수정이 필요하면 이메일로 문의해 주세요.', '서류 결과는 {email} 주소로 보내 드립니다.'],
} as const

export const APPLY_BUTTONS = {
  toQuestions: '질문에 답하기',
  toReview: '작성 내용 확인하기',
  backToReview: '확인 화면으로 돌아가기',
  submit: '지원서 제출하기',
  retry: '지원서 다시 제출하기',
  sending: '제출하는 중',
  checking: '확인하는 중',
  toGuide: '지원 안내로 돌아가기',
  toInfo: '기본 정보로 돌아가기',
  backToQuestions: '질문으로 돌아가기',
  progress: '이 단계의 필수 항목 {total}개 중 {done}개를 입력했습니다.',
  progressAll: '이 단계의 필수 항목 {total}개를 모두 입력했습니다.',
} as const

/** 동의 둘과 펼쳐 보는 요약 */
export const APPLY_CONSENT = {
  all: '모두 동의합니다',
  required: '(필수)',
  privacy: '개인정보 수집 및 이용에 동의합니다',
  privacyMore: '요약 보기',
  summary: [
    { k: '수집 항목', v: '이름, 학번, 학과, 이메일, 연락처(선택), 지원 파트, 답변' },
    { k: '이용 목적', v: '지원자 선발과 결과 안내, 합격 후 회원 계정 생성' },
    { k: '학번 관리', v: '본인 확인과 회원 계정 생성에만 사용합니다. AI에는 보내지 않으며, 운영진 목록에는 일부를 가리고 표시합니다.' },
    { k: '보유 기간', v: '제출일로부터 1년이 지나면 삭제' },
    { k: '처리 위탁', v: `${PRIVACY_PROCESSOR_SUMMARY}, 미국으로 이전` },
  ],
  full: '개인정보 처리방침 전문 보기',
  ai: 'AI 채점 활용에 동의합니다',
  aiMore: 'AI 채점 안내 보기',
  aiList: [
    'AI에는 평가 항목에 해당하는 답변만 보냅니다. 이름, 학번, 학과, 이메일, 연락처는 보내지 않습니다.',
    'AI(Google Gemini)에 보낸 답변은 Google의 AI 학습이나 서비스 개선에 쓰이지 않습니다.',
    'AI 점수는 운영진이 검토할 때 참고만 하며, 합격 여부는 운영진이 결정합니다.',
  ],
  errorBoth: '두 항목에 모두 동의해야 제출할 수 있습니다.',
  errorPrivacy: '개인정보 수집 및 이용에 동의해 주세요.',
  errorAi: 'AI 채점 활용에 동의해 주세요.',
} as const

export const APPLY_DIALOG = {
  leave: { title: '지원서에서 나갈까요?', body: ['작성한 내용을 이 브라우저에 저장했습니다.', '다시 들어오면 이어서 작성할 수 있습니다.'], unsaved: ['작성한 내용을 저장하지 못했습니다.', '나가면 작성한 내용이 사라집니다.'], ok: '나가기', stay: '계속 작성하기' },
  wipe: { title: '모두 지우고 새로 작성할까요?', body: ['지난번에 작성한 내용은 되돌릴 수 없습니다.'], ok: '모두 지우기', stay: '닫기' },
} as const

export const APPLY_DONE = {
  title: ['지원서를', '제출했습니다'],
  lead: ['서류 결과는 접수를 마감한 뒤', '{email} 주소로 보내 드립니다.'],
  home: '홈으로 가기',
  receipt: '접수 내용',
  rows: { id: '접수 번호', at: '제출 시각', part: '지원 파트', email: '이메일' },
  notes: ['접수 확인 메일은 따로 보내지 않으니 이 화면을 저장해 두세요.', '서류 결과 메일이 보이지 않으면 스팸함도 확인해 주세요.'],
  contact: ['수정이 필요하면', '주소로 문의해 주세요.'],
  next: '다음 단계',
  steps: [
    { name: '지원서 접수', when: '제출 완료', body: [] },
    { name: '서류 결과 안내', when: '접수 마감 후', body: ['합격 여부와 관계없이 이메일로 알려 드립니다.'] },
    { name: '면접', when: '서류 합격자', body: ['면접 일시와 장소를 이메일로 안내합니다.'] },
    { name: '최종 결과 안내', when: '면접 후', body: ['합격하면 홈페이지 초대 메일도 함께 보내 드립니다.'] },
  ],
} as const

/** 지원서를 쓸 수 없을 때 */
export const APPLY_CLOSED = {
  none: { title: ['지금은', '모집 기간이 아닙니다'], lead: ['{gen}기 모집을 시작하면 인스타그램', '{handle}에 공지합니다.'] },
  soon: { title: ['{gen}기 모집을', '{start}에 시작합니다'], lead: ['모집을 시작하면 이 화면에서', '지원서를 작성할 수 있습니다.'] },
  ended: { title: ['{gen}기 모집을', '마감했습니다'], lead: ['다음 모집 소식은 인스타그램', '{handle}에 공지합니다.'] },
  preparing: { title: ['지원서를', '준비하고 있습니다'], lead: ['질문을 공개하면 인스타그램', '{handle}에 공지합니다.'] },
  /** 작성하는 사이 마감됐을 때 */
  late: { title: ['모집이 마감되어', '제출할 수 없습니다'], lead: ['{end}까지 제출한', '지원서만 접수됩니다.'], leadNoEnd: ['모집 기간에 제출한 지원서만 접수됩니다.'] },
} as const

export const APPLY_STATE = {
  loading: '지원서를 불러오는 중입니다',
  failed: '지원서를 불러오지 못했습니다',
  failedBody: '잠시 후 다시 시도해 주세요.',
  retry: '다시 불러오기',
} as const

/** 제출하지 못했을 때. 입력한 내용은 지우지 않는다 */
export const APPLY_ERRORS = {
  duplicatedId: '이미 이 학번으로 제출한 지원서가 있습니다. 수정이 필요하면 {mail} 주소로 문의해 주세요.',
  duplicated: '이 학번이나 이메일로 제출한 지원서가 이미 있습니다. 수정이 필요하면 {mail} 주소로 문의해 주세요.',
  formChanged: '모집 질문이 바뀌어 새로 불러왔습니다. 작성한 내용은 그대로 있으니 확인하고 다시 제출해 주세요.',
  invalid: '입력한 내용을 다시 확인해 주세요.',
  failed: '지원서를 제출하지 못했습니다. 작성한 내용은 그대로 있으니 잠시 후 다시 제출해 주세요.',
} as const
