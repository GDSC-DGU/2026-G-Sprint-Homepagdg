import { AdminRepoError, type AdminErrorCode } from './errors'

/**
 * 관리자 API 를 부르는 공통 함수 (http 저장소가 같이 쓴다. 명세: docs/api/openapi.yaml).
 * 주소: {baseUrl}/v1/admin/... (baseUrl 기본 '/api', 관리자 전용이 아닌 API 는 root 로 바꾼다). body 가 FormData 면 파일 올리기. 로그인한 운영진의 access token 을 Authorization: Bearer 로 붙인다.
 * 응답 { success: true, data } 는 data 만, { success: false, code, message } 는 AdminRepoError(상태 코드 → code, 서버 문장 그대로)로 던진다.
 * 서버의 오류 코드(예: STUDENT_ID_ALREADY_EXISTS)는 detail.code 에 있다.
 */
export interface AdminHttpOptions {
  baseUrl?: string
  fetcher?: typeof fetch
  /** Authorization: Bearer 에 붙일 값 (로그인 전이면 null). 부를 때마다 읽는다 */
  getAccessToken: () => string | null
}

export type AdminCall = <T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) => Promise<T>

const STATUS_CODE: Record<number, AdminErrorCode> = {
  400: 'VALIDATION',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  410: 'NOT_FOUND',
  423: 'LOCKED',
  429: 'RATE_LIMITED',
  502: 'MAIL_FAILED',
}
const UNREADABLE = '서버 응답을 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.'

export function createAdminCall({ baseUrl = '/api', fetcher = (...args) => fetch(...args), getAccessToken }: AdminHttpOptions, root = '/v1/admin'): AdminCall {
  return async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const isFile = body instanceof FormData
    const token = getAccessToken()
    let res: Response
    try {
      res = await fetcher(`${baseUrl}${root}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          // 파일은 브라우저가 구분자까지 넣어 Content-Type 을 정한다
          ...(body === undefined || isFile ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
      })
    } catch {
      throw new AdminRepoError('NETWORK', '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.')
    }
    let json: unknown = null
    try {
      json = await res.json()
    } catch {
      // 본문 없음 · JSON 아님 → 아래에서 상태 코드로
    }
    if (res.ok && isSuccess<T>(json)) return json.data
    const code = res.ok ? 'NETWORK' : (STATUS_CODE[res.status] ?? 'NETWORK')
    if (isFailure(json)) throw new AdminRepoError(code, json.message || UNREADABLE, { detail: { code: json.code, status: res.status } })
    throw new AdminRepoError(code, UNREADABLE, { detail: { status: res.status } })
  }
}

/** 서버의 오류 코드 → 화면 문장. field 가 있으면 그 입력칸 아래에 보인다 */
export type KnownErrors = Readonly<Record<string, { message: string; field?: string }>>

/** 어느 구역이나 같은 실패 */
export const COMMON_ERRORS = {
  AUTH_REQUIRED: { message: '로그인이 끝났습니다. 다시 로그인해 주세요.' },
  FORBIDDEN: { message: '운영진만 사용할 수 있습니다.' },
} as const satisfies KnownErrors

/** 서버의 실패 문장은 짧은 말이라, 아는 오류 코드는 화면 문장으로 바꾼다. 모르는 코드는 서버 문장 그대로 */
export function inOurWords(call: AdminCall, known: KnownErrors): AdminCall {
  return async (method, path, body) => {
    try {
      return await call(method, path, body)
    } catch (e) {
      const code = e instanceof AdminRepoError ? serverCodeOf(e) : null
      if (!(e instanceof AdminRepoError) || !code || !Object.hasOwn(known, code)) throw e
      const { message, field } = known[code]
      throw new AdminRepoError(e.code, message, { detail: e.detail, ...(field && { fields: { [field]: message } }) })
    }
  }
}

/** 주소에 끼워 넣는 id */
export const seg = (id: string) => encodeURIComponent(id)

/** 서버가 준 오류 코드. 없으면 null */
export function serverCodeOf(e: AdminRepoError): string | null {
  return isObject(e.detail) && typeof e.detail.code === 'string' ? e.detail.code : null
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isSuccess = <T>(v: unknown): v is { success: true; data: T } => isObject(v) && v.success === true && 'data' in v
const isFailure = (v: unknown): v is { success: false; code: string; message: string } => isObject(v) && v.success === false && typeof v.code === 'string'
