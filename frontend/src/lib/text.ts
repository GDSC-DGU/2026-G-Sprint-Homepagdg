/**
 * 글자 다듬기 (화면과 상관없는 계산). text.test.ts 에 테스트.
 */

/** 보이지 않는 낱말 이음표 (U+2060): 이 자리에서는 줄을 바꾸지 않는다 */
export const WORD_JOINER = '⁠'

/**
 * 영문 하이픈 낱말('G-Sprint' · 'GDSC-DGU')이 하이픈에서 줄이 바뀌어 'G-' 만 줄 끝에 남지 않게,
 * 하이픈 뒤에 낱말 이음표를 넣는다. 화면에 그리는 글자에만 쓴다 (검색 · 주소 · 데이터에는 쓰지 않는다).
 * 숫자 기간('2026.08~09')은 하이픈이 아니라 대시라 그대로다.
 */
export function keepHyphenated(text: string): string {
  return text.replace(/([A-Za-z0-9])-(?=[A-Za-z])/g, `$1-${WORD_JOINER}`)
}

/**
 * '할 수 있었다', '많은 것 같다' 처럼 붙여 읽는 말이 줄 끝에서 갈라지지 않게 사이를 줄바꿈 없는 빈칸으로 바꾼다.
 * 가운데 정렬한 긴 인용문(지원하기 후기)에만 쓴다.
 */
export function keepPhrases(text: string): string {
  return text.replace(/ 수 있/g, '\u00a0수\u00a0있').replace(/ (것|거) 같/g, ' $1\u00a0같')
}

/** '(18:00)에' 처럼 닫는 괄호 뒤의 조사가 다음 줄로 떨어지지 않게 한다 */
export function keepParticle(text: string): string {
  return text.replace(/\)(?=[가-힣])/g, `)${WORD_JOINER}`)
}

const encoder = new TextEncoder()

/**
 * UTF-8 바이트 수. 게시판 API 는 글자 수가 아니라 바이트로 센다 (제목 300byte · 내용 3000byte · 댓글 500byte).
 * 영문 · 숫자 · 공백은 1byte, 한글은 보통 3byte, 이모지는 4byte.
 */
export function utf8Bytes(text: string): number {
  return encoder.encode(text).length
}

/** 찾은 말이 보이게 앞을 자른다. 찾은 말이 room 글자 안에 있으면 그대로 두고, 뒤쪽에 있으면 그 앞 몇 글자부터 보여 준다 */
export function excerpt(text: string, words: readonly string[], room: number): string {
  const low = text.toLowerCase()
  const hit = words
    .map((w) => ({ at: low.indexOf(w), size: w.length }))
    .filter((h) => h.at >= 0)
    .sort((a, b) => a.at - b.at)[0]
  if (!hit || hit.at + hit.size <= room) return text
  const from = hit.at - Math.floor(room * 0.3)
  const space = text.indexOf(' ', from)
  return `… ${text.slice(space >= 0 && space < hit.at ? space + 1 : from)}`
}

const isUrl = (text: string) => {
  try {
    return Boolean(new URL(text).hostname)
  } catch {
    return false
  }
}

/** 글에서 http(s) 주소만 골라 나눈다. 주소 뒤에 붙은 마침표, 쉼표, 닫는 괄호와 한글은 주소에 넣지 않는다 */
export function linkParts(text: string): { text: string; link: boolean }[] {
  const out: { text: string; link: boolean }[] = []
  let at = 0
  for (const m of text.matchAll(/https?:\/\/[^\s<>"'가-힣ㄱ-ㅎㅏ-ㅣ]+/g)) {
    const url = m[0].replace(/[.,;:!?)\]}]+$/, '')
    if (!isUrl(url)) continue
    if (m.index > at) out.push({ text: text.slice(at, m.index), link: false })
    out.push({ text: url, link: true })
    at = m.index + url.length
  }
  if (at < text.length) out.push({ text: text.slice(at), link: false })
  return out
}

/** 찾은 말을 기준으로 글을 나눈다. 홀수 번째가 찾은 말 */
export function splitHits(text: string, words: readonly string[]): string[] {
  const re = words.filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return re.length ? text.split(new RegExp(`(${re.join('|')})`, 'gi')) : [text]
}
