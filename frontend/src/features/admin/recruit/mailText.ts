import { BODY_MAX, MAIL_VARIABLES, SUBJECT_MAX, variablesFor, type MailTemplateKey } from '../data/recruit/mail'

/**
 * 메일 문구 화면의 글. API 에는 {{name}} 으로 저장하고, 화면에서는 '{이름}' 으로 보이고 고친다 (변수 이름은 API-RCT-022 label).
 */
export interface MailDraft {
  subject: string
  body: string
}

const LABEL = new Map(MAIL_VARIABLES.map((v) => [v.key, v.label]))
const KEY = new Map(MAIL_VARIABLES.map((v) => [v.label, v.key]))
/** 중괄호로 감싼 말. '{{name}}' 처럼 두 겹인 것도 하나로 본다 */
const TOKEN = /\{\{[^{}]*\}\}|\{[^{}]*\}/g
const nameOf = (token: string) => token.replace(/[{}]/g, '').trim()

/** 저장된 글 → 화면: '{{name}}' → '{이름}'. 모르는 변수는 그대로 */
export const toView = (text: string) => text.replace(/\{\{\s*([^{}]*?)\s*\}\}/g, (whole, key: string) => (LABEL.has(key) ? `{${LABEL.get(key)}}` : whole))
/** 화면 → 저장할 글: '{이름}' → '{{name}}' */
export const toStored = (text: string) => text.replace(TOKEN, (whole) => (KEY.has(nameOf(whole)) ? `{{${KEY.get(nameOf(whole))}}}` : whole))

/** 이 메일에서 쓸 수 없는 항목 ('{전화번호}', 서류 불합격의 '{면접 일시}') */
export function unknownTokens(text: string, key: MailTemplateKey): string[] {
  const allowed = new Set(variablesFor(key).map((v) => v.label))
  return [...new Set(text.match(TOKEN) ?? [])].filter((t) => !allowed.has(nameOf(t)))
}

export function mailErrors(key: MailTemplateKey, d: MailDraft): Partial<MailDraft> {
  const check = (text: string, empty: string, max: number) => {
    if (!text.trim()) return empty
    if (toStored(text).length > max) return `${max.toLocaleString()}자 이내로 입력해 주세요.`
    const bad = unknownTokens(text, key)
    return bad.length ? `이 메일에서 사용할 수 없는 항목입니다: ${bad.join(', ')}` : undefined
  }
  const subject = check(d.subject, '메일 제목을 입력해 주세요.', SUBJECT_MAX)
  const body = check(d.body, '본문을 입력해 주세요.', BODY_MAX)
  return { ...(subject && { subject }), ...(body && { body }) }
}

/** 서류 합격 메일에 빠진 면접 안내 ('면접 일시' · '면접 장소') */
export const missingInterview = (key: MailTemplateKey, body: string) => (key === 'DOC_PASS' ? ['면접 일시', '면접 장소'].filter((v) => !body.includes(`{${v}}`)) : [])

/** 고른 글을 굵게(**글**), 이미 굵으면 되돌린다 */
export function toggleBold(text: string, start: number, end: number): { text: string; start: number; end: number } {
  const picked = text.slice(start, end)
  const inner = /^\*\*([\s\S]+)\*\*$/.exec(picked)?.[1]
  const next = inner ?? `**${picked}**`
  return { text: text.slice(0, start) + next + text.slice(end), start, end: start + next.length }
}

/** 미리보기의 글 한 조각. sample 예시 값으로 바꾼 것 · bad 쓸 수 없는 항목 */
export interface Piece {
  text: string
  bold: boolean
  mark?: 'sample' | 'bad'
}
export interface Line {
  /** '- ' 로 시작하는 목록 줄 */
  item: boolean
  pieces: Piece[]
}

/** 화면의 글 → 받는 사람이 볼 줄들 (굵게 · 목록 · 예시 값). values 가 null 이면 중괄호를 글자 그대로 둔다 */
export function previewLines(text: string, values: Readonly<Record<string, string>> | null): Line[] {
  return text.split('\n').map((raw) => {
    const item = /^- /.test(raw)
    const parts = (item ? raw.slice(2) : raw).split('**')
    // 짝이 맞지 않는 ** 는 그대로 보인다
    if (parts.length % 2 === 0) parts.splice(-2, 2, `${parts.at(-2)}**${parts.at(-1)}`)
    const pieces = parts.flatMap((part, i) =>
      part
        .split(/(\{\{[^{}]*\}\}|\{[^{}]*\})/)
        .filter(Boolean)
        .map((t): Piece => {
          const bold = i % 2 === 1
          if (!values || !t.startsWith('{') || !t.endsWith('}')) return { text: t, bold }
          const value = values[nameOf(t)]
          return value === undefined ? { text: t, bold, mark: 'bad' } : { text: value, bold, mark: 'sample' }
        }),
    )
    return { item, pieces }
  })
}
