import { TEAMS_ERRORS } from '@/content/teams'
import { TeamsError } from './repository'
import type { Attachment } from './types'

/**
 * 공개 게시판 API 를 부르는 공통 함수 (팀원 찾기와 소식이 같이 쓴다. docs/api/openapi.yaml API-BRD-001~010).
 * 주소: {baseUrl}/v1/... (baseUrl 기본 '/api'). 응답은 data 만 꺼내고, 아는 실패는 TeamsError 로 바꾼다.
 */
export interface BoardApiOptions {
  baseUrl?: string
  fetcher?: typeof fetch
  /** 부를 때마다 읽는다 (로그인 전이면 null) */
  getAccessToken: () => string | null
}

export interface ApiPage {
  totalElements: number
  totalPages: number
}
export interface ApiFile {
  fileId: string
  fileName: string
  size: number
}

/** 서버의 오류 코드 → 화면에 보일 오류. 여기 없는 것(서버 오류 · 연결 끊김)은 화면이 하던 일에 맞는 문장을 쓴다 (errorText 의 fallback) */
export const KNOWN: Record<string, () => TeamsError> = {
  AUTH_REQUIRED: () => new TeamsError('UNAUTHORIZED', TEAMS_ERRORS.signedOut),
  NOT_AUTHOR: () => new TeamsError('NOT_AUTHOR', TEAMS_ERRORS.notAuthor),
  NOT_FOUND: () => new TeamsError('NOT_FOUND', TEAMS_ERRORS.notFound),
  POST_DELETED: () => new TeamsError('DELETED', TEAMS_ERRORS.deleted),
  VALIDATION_FAILED: () => new TeamsError('INVALID', TEAMS_ERRORS.invalid),
  RECRUIT_PERIOD_ENDED: () => new TeamsError('INVALID', TEAMS_ERRORS.reopen, { fields: { endDate: TEAMS_ERRORS.reopen } }),
  INVALID_ATTACHMENT: () => new TeamsError('INVALID', TEAMS_ERRORS.reattach, { fields: { attachmentIds: TEAMS_ERRORS.reattach } }),
  INVALID_FILE: () => new TeamsError('INVALID', TEAMS_ERRORS.fileRejected),
  FILE_NOT_FOUND: () => new TeamsError('NOT_FOUND', TEAMS_ERRORS.fileGone),
}

export function createBoardCall({ baseUrl = '/api', fetcher = (...args) => fetch(...args), getAccessToken }: BoardApiOptions) {
  /** as: 'member' 면 로그인 토큰을 붙인다. body 가 FormData 면 파일 올리기 */
  return async <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, { as = 'anyone', body }: { as?: 'anyone' | 'member'; body?: unknown } = {}): Promise<T> => {
    const token = as === 'member' ? getAccessToken() : null
    const isFile = body instanceof FormData
    const res = await fetcher(`${baseUrl}/v1${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        // 파일은 브라우저가 구분자까지 넣어 Content-Type 을 정한다
        ...(body === undefined || isFile ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
    })
    const json: unknown = await res.json().catch(() => null)
    if (res.ok && isObject(json) && json.success === true) return json.data as T
    const code = isObject(json) && typeof json.code === 'string' ? json.code : res.status === 401 ? 'AUTH_REQUIRED' : ''
    throw (Object.hasOwn(KNOWN, code) ? KNOWN[code]() : new Error(`게시판 API ${method} ${path}: ${res.status} ${code}`))
  }
}
export type BoardCall = ReturnType<typeof createBoardCall>

export const toFile = (f: ApiFile): Attachment => ({ id: f.fileId, name: f.fileName, size: f.size })

/** 첨부파일을 내려받을 주소 (API-BRD-010) */
export const fileUrlOf = async (call: BoardCall, file: Attachment) => (await call<{ downloadUrl: string }>('GET', `/files/${seg(file.id)}/download`)).downloadUrl

/** 주소에 끼워 넣는 id */
export const seg = (id: string) => encodeURIComponent(id)
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
