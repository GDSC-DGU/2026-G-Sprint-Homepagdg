/**
 * 팀원 찾기(/teams) 문구: 목록 · 글 보기 · 글쓰기와 수정 (2026-12-23 새 디자인).
 * {n} = 개수, {total} = 전체 글, {open} = 모집 중인 글, {name} = 로그인한 사람, {next} = 다음 모집 기수, {max} = 제한, {file} = 파일 이름.
 * 문구 규칙은 content.test.ts 가 잡는다 (docs/CONTENT.md 1장). 오류는 '무엇을 어떻게'로 쓴다.
 */

export const TEAMS_TOP = {
  title: '팀원 찾기',
  lead: '프로젝트, 스터디, 공모전을 함께할 멤버를 찾아보세요.',
  write: '모집 글 쓰기',
  loginWrite: '로그인하고 모집 글 쓰기',
  notMember: '아직 GDGoC DGU 멤버가 아니라면',
  notMemberShort: '아직 멤버가 아니라면',
  join: '{next}기 지원 안내',
} as const

/** 예시 글일 때 붙는 한 줄 (teamsRepo.ts TEAMS_SAMPLE). Short 는 폰 */
export const TEAMS_EXAMPLE = {
  list: '예시 화면입니다. 실제 모집 글이 아니며, 작성한 글과 댓글은 저장되지 않습니다.',
  listShort: '예시 화면입니다. 실제 모집 글이 아닙니다.',
  post: '예시 화면입니다. 실제 모집 글이 아닙니다.',
  postShort: '예시 화면입니다.',
  write: '예시 화면입니다. 작성한 글은 저장되지 않습니다.',
  contact: '예시 글이라 연결된 연락처가 없습니다.',
} as const

export const TEAMS_LIST = {
  all: '전체',
  categories: '분류',
  search: '제목, 내용, 작성자 검색',
  searchShort: '모집 글 검색',
  clearSearch: '검색어 삭제하기',
  openOnly: '모집 중인 글만 보기',
  part: '모집 파트',
  allParts: '전체 파트',
  sort: '정렬',
  filter: '필터',
  reset: '필터 초기화하기',
  total: '전체 {total}개,',
  open: '모집 중 {open}개',
  found: '검색 결과 {n}개',
  filtered: '조건에 맞는 글 {n}개',
  soon: '마감 임박',
  latest: '최신 글',
  clip: '첨부파일 있음',
  people: '{n}명 모집',
  comments: '댓글 {n}',
  views: '조회 {n}',
  anyPart: '파트 무관',
  pages: '페이지 이동',
  page: '페이지',
  prev: '이전 페이지',
  next: '다음 페이지',
} as const

export const TEAMS_EMPTY = {
  title: '조건에 맞는 글이 없습니다',
  search: '다른 검색어로 찾아보세요.',
  both: '검색어를 바꾸거나 필터를 초기화해 보세요.',
  filter: '필터를 초기화하면 전체 글을 볼 수 있습니다.',
  none: { title: '아직 모집 글이 없습니다', body: '함께할 멤버를 찾는 첫 글을 올려 보세요.' },
} as const

/** 불러오는 중 · 못 불러왔을 때 */
export const TEAMS_LOAD = {
  loading: '모집 글을 불러오는 중입니다.',
  failed: { title: '모집 글을 불러오지 못했습니다', body: '잠시 후 다시 시도해 주세요.', retry: '다시 불러오기' },
  offline: { title: '인터넷 연결을 확인해 주세요', body: '연결되면 자동으로 다시 불러옵니다.' },
  comments: { loading: '댓글을 불러오는 중입니다.', failed: '댓글을 불러오지 못했습니다.' },
  /** 지웠거나 없는 글 */
  gone: { title: ['글을 찾을', '수 없습니다'], body: ['삭제되었거나 주소가 바뀐 글입니다.'] },
  back: '팀원 찾기로 돌아가기',
} as const

export const TEAMS_POST = {
  back: '팀원 찾기',
  edited: '수정됨',
  edit: '수정',
  remove: '삭제',
  saved: '수정한 내용을 저장했습니다.',
  period: '모집 기간',
  oneDay: '{day} 하루',
  parts: '모집 파트',
  people: '모집 인원',
  peopleN: '{n}명',
  peopleAny: '제한 없음',
  author: '작성자',
  files: '첨부파일',
  download: '다운로드',
  /** 연락 링크 종류를 모를 때. 알면 '오픈채팅으로 연락하기'처럼 rules.ts contactAction 이 만든다 */
  contact: '연락 링크 열기',
  contactBy: '{by} 연락하기',
  contactComment: '댓글로 연락하기',
  loginComment: '로그인하고 댓글 쓰기',
  over: '모집이 마감된 글입니다.',
  copy: '링크 복사',
  copied: '링크를 복사했습니다.',
  copyFailed: '링크를 복사하지 못했습니다. 주소창의 주소를 직접 복사해 주세요.',
  close: '모집 마감하기',
  closed: "모집을 마감했습니다. 목록에도 '마감'으로 표시됩니다.",
  reopen: '다시 모집하기',
  reopened: '모집을 다시 시작했습니다.',
  ended: '마감일이 지나 모집이 끝났습니다.',
  extend: '마감일 바꾸기',
  prev: '이전 글',
  next: '다음 글',
  near: '이전 글과 다음 글',
  others: '모집 중인 다른 글',
  seeAll: '전체 보기',
} as const

export const TEAMS_COMMENT = {
  title: '댓글',
  owner: '작성자',
  none: '아직 댓글이 없습니다.',
  noneAsk: '아직 댓글이 없습니다. 궁금한 점을 묻거나 참여 의사를 남겨 보세요.',
  label: '댓글 작성',
  help: ['{name} 이름으로 등록됩니다.', '등록한 댓글은 수정하거나 삭제할 수 없습니다.'],
  count: '{n} / {max}자',
  submit: '댓글 등록하기',
  done: '댓글을 등록했습니다.',
  membersOnly: '댓글은 GDGoC DGU 멤버만 쓸 수 있습니다.',
} as const

export const TEAMS_REMOVE = {
  title: '이 글을 삭제할까요?',
  body: '삭제한 글은 되돌릴 수 없습니다.',
  bodyComments: '댓글 {n}개도 함께 삭제되며, 되돌릴 수 없습니다.',
  stay: '닫기',
  ok: '글 삭제하기',
  done: { title: ['글을', '삭제했습니다'], body: ['글에 달린 댓글도 함께 삭제했습니다.'], bodyPlain: ['목록에서도 더는 보이지 않습니다.'] },
} as const

export const TEAMS_WRITE = {
  title: '모집 글 쓰기',
  editTitle: '모집 글 수정',
  backToPost: '글로 돌아가기',
  content: '글 내용',
  category: '분류',
  name: '제목',
  namePlaceholder: '예: 분실물 앱 개발자 두 분을 찾습니다',
  body: '내용',
  bodyPlaceholder: '예: 매주 수요일 저녁에 모여 두 달 동안 만듭니다. 처음이어도 괜찮습니다.',
  bodyHelp: '무엇을 하는지, 언제 어떻게 모이는지 알려 주세요.',
  count: '{n} / {max}자',
  files: '첨부파일',
  attach: '파일 첨부하기',
  attaching: '파일을 첨부하는 중입니다',
  detach: '삭제',
  filesHelp: 'PDF, JPG, PNG 파일을 최대 2개, 개당 10MB까지 첨부할 수 있습니다.',
  filesDrop: '파일을 끌어다 놓아도 됩니다.',
  terms: '모집 조건',
  period: '모집 기간',
  start: '시작일',
  end: '마감일',
  periodHelp: '마감일이 지나면 자동으로 마감됩니다.',
  parts: '모집 파트',
  partsHelp: '여러 개 선택할 수 있습니다. 선택하지 않으면 모든 파트를 모집합니다.',
  people: '모집 인원',
  peopleAny: '제한 없음',
  peopleN: '{n}명',
  contact: '연락 링크',
  contactPlaceholder: '예: open.kakao.com/o/example',
  contactHelp: '카카오톡 오픈채팅이나 디스코드 초대 링크를 입력해 주세요. 입력하지 않으면 댓글로 연락을 받습니다.',
  status: '모집 상태',
  statusOpen: '모집 중',
  statusClosed: '마감',
  statusHelp: '인원이 모두 모이면 마감일 전에도 마감할 수 있습니다.',
  by: '{name} 이름으로 게시됩니다.',
  cancel: '취소',
  submit: '모집 글 게시하기',
  submitting: '게시하는 중입니다',
  save: '수정한 내용 저장하기',
  saving: '저장하는 중입니다',
  problems: '확인이 필요한 항목이 {n}개 있습니다.',
  done: { title: ['모집 글을', '게시했습니다'], body: ['인원이 모두 모이면', '마감일 전에도 마감할 수 있습니다.'], view: '작성한 글 보기' },
  checking: '로그인 상태를 확인하는 중입니다.',
  notAuthor: { title: ['작성자만', '수정할 수 있습니다'], body: ['이 글을 쓴 계정으로 로그인했는지 확인해 주세요.'] },
} as const

/** 쓰던 내용이 있을 때 나가기 전에 묻는 팝업 */
export const TEAMS_LEAVE = {
  create: { title: '저장하지 않고 나갈까요?', body: ['작성한 내용이 모두 사라집니다.'], stay: '계속 작성하기' },
  edit: { title: '수정한 내용을 저장하지 않고 나갈까요?', body: ['올린 글은 수정하기 전 그대로 남습니다.'], stay: '계속 수정하기' },
  ok: '저장하지 않고 나가기',
} as const

export const TEAMS_ERRORS = {
  category: '분류를 선택해 주세요.',
  title: '제목을 입력해 주세요.',
  titleLong: '제목을 {max}자 이내로 입력해 주세요.',
  content: '내용을 입력해 주세요.',
  contentLong: '내용을 {max}자 이내로 입력해 주세요.',
  start: '시작일을 선택해 주세요.',
  end: '마감일을 선택해 주세요.',
  endBeforeStart: '마감일은 시작일이나 그 뒤로 선택해 주세요.',
  endPast: '마감일은 오늘이나 그 뒤로 선택해 주세요.',
  reopen: '다시 모집하려면 마감일을 오늘이나 그 뒤로 바꿔 주세요.',
  parts: '모집 파트를 다시 선택해 주세요.',
  people: '모집 인원을 다시 선택해 주세요.',
  contact: '주소를 확인해 주세요. 예: open.kakao.com/o/example',
  files: '파일은 최대 {max}개까지 첨부할 수 있습니다.',
  fileType: '{file} 파일은 첨부할 수 없습니다. PDF, JPG, PNG 파일을 선택해 주세요.',
  fileSize: '{file} 파일이 10MB를 넘습니다. 용량을 줄여 다시 첨부해 주세요.',
  fileFailed: '{file} 파일을 첨부하지 못했습니다. 잠시 후 다시 첨부해 주세요.',
  comment: '댓글 내용을 입력해 주세요.',
  commentLong: '댓글을 {max}자 이내로 입력해 주세요.',
  publishFailed: '글을 게시하지 못했습니다. 작성한 내용은 그대로 있으니 잠시 후 다시 게시해 주세요.',
  saveFailed: '글을 저장하지 못했습니다. 수정한 내용은 그대로 있으니 잠시 후 다시 저장해 주세요.',
  commentFailed: '댓글을 등록하지 못했습니다. 작성한 내용은 그대로 있으니 잠시 후 다시 등록해 주세요.',
  removeFailed: '글을 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  statusFailed: '모집 상태를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.',
  downloadFailed: '{file} 파일을 다운로드하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  /** 아래는 저장소(서버)가 받아 주지 않은 까닭 */
  invalid: '입력한 내용을 확인해 주세요.',
  reattach: '파일을 다시 첨부해 주세요.',
  fileRejected: '첨부할 수 없는 파일입니다. 10MB 이하의 PDF, JPG, PNG 파일을 선택해 주세요.',
  fileGone: '파일을 찾을 수 없습니다. 글쓴이가 파일을 뺐을 수 있습니다.',
  notFound: '없는 글입니다.',
  deleted: '삭제된 글입니다.',
  /** 쓰는 사이에 로그인 1시간이 끝났을 때 */
  signedOut: '로그인 시간이 지났습니다. 새 탭에서 로그인한 뒤 다시 눌러 주세요. 작성한 내용은 그대로 있습니다.',
  notAuthor: '작성자만 글을 수정하거나 삭제할 수 있습니다.',
} as const
