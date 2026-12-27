/**
 * 방문자가 보는 운영 배포(gdgoc-dgu.com)에서 무엇을 열지.
 * 실제 서버에 연결하기 전의 로그인 · 팀원 찾기 · 관리자는 예시 계정과 예시 글이라, 운영에서는 화면과 링크를 모두 숨긴다 (4기 Organizer 결정 2026-12-25).
 * Vercel Production 환경변수에 VITE_AUTH=google, VITE_TEAMS=live 를 넣으면 저절로 열린다.
 * 개발 화면 · dev.gdgoc-dgu.com · PR 미리보기에서는 늘 보인다. 테스트: openParts.test.ts
 */
interface Env {
  /** 'production' 이면 운영 빌드 (vite.config.ts 가 Vercel 의 VERCEL_ENV 를 보고 넣는다) */
  VITE_DEPLOY?: string
  VITE_AUTH?: string
  VITE_DATA_SOURCE?: string
  VITE_TEAMS?: string
}

/**
 * 로그인 방식 정하기. 로그인만 실제 서버로 돌리고 공개 사이트 데이터는 예시로 둘 수 있게 VITE_DATA_SOURCE 와 따로 둔다.
 * - VITE_AUTH=google : 실제 Google 로그인 (백엔드 /api/v1/auth)
 * - VITE_AUTH=example : 예시 계정 로그인
 * - 비어 있으면 VITE_DATA_SOURCE 를 따른다 (http → google, 그 밖 → example)
 */
export function authModeFrom(env: Pick<Env, 'VITE_AUTH' | 'VITE_DATA_SOURCE'>): 'google' | 'example' {
  if (env.VITE_AUTH === 'google' || env.VITE_AUTH === 'example') return env.VITE_AUTH
  return env.VITE_DATA_SOURCE === 'http' ? 'google' : 'example'
}

export function openPartsFrom(env: Env): { login: boolean; teams: boolean } {
  const preview = env.VITE_DEPLOY !== 'production'
  return { login: preview || authModeFrom(env) === 'google', teams: preview || env.VITE_TEAMS === 'live' }
}

const OPEN = openPartsFrom(import.meta.env)
/** 로그인(/login) · 초대 링크(/invite) · 관리자(/admin)를 여는지 */
export const LOGIN_OPEN = OPEN.login
/** 팀원 찾기(/teams)를 여는지 */
export const TEAMS_OPEN = OPEN.teams
