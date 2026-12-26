/**
 * 로그인 시간 안내: 화면 아래 알림과 '다시 로그인해 주세요' 팝업 (모든 화면에 뜬다. features/auth/AuthProvider.tsx).
 * 모든 화면이 처음부터 받는 파일이라 짧게 둔다. 로그인 화면 문구는 content/login.ts.
 */

export const SESSION_NOTICE = {
  /** 로그인한 지 55분 */
  soon: { text: '5분 뒤 자동으로 로그아웃됩니다.', detail: '작성하던 내용은 사라지지 않습니다.' },
  /** 다른 탭에서 다시 로그인해 이 탭도 로그인됐을 때 */
  back: { text: '다시 로그인했습니다.', detail: '이어서 저장할 수 있습니다.' },
  adminOnly: { text: '운영진만 볼 수 있는 페이지입니다.' },
  close: '닫기',
} as const

/** 글을 쓰는 사이에 로그아웃됐을 때 */
export const SESSION_ENDED = {
  title: '다시 로그인해 주세요',
  keep: '작성하던 내용은 그대로 있습니다. 새 탭에서 로그인하고 돌아오면 이어서 저장할 수 있습니다.',
  close: '닫기',
  login: '다시 로그인하기',
} as const

/** 로그아웃된 이유 (서버의 오류 코드) */
export const SIGNED_OUT = {
  SESSION_EXPIRED: '로그인한 지 1시간이 지나 로그아웃되었습니다.',
  SESSION_REVOKED: '로그인이 해제되었습니다.',
  other: '로그아웃되었습니다.',
  next: '다시 로그인해 주세요.',
} as const

/** 서버 오류 · 연결 실패 (F-COM-003) */
export const TEMPORARY_ERROR = '로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.'
