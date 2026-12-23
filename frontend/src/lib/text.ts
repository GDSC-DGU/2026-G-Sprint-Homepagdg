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

const encoder = new TextEncoder()

/**
 * UTF-8 바이트 수. 게시판 API 는 글자 수가 아니라 바이트로 센다 (제목 300byte · 내용 3000byte · 댓글 500byte).
 * 영문 · 숫자 · 공백은 1byte, 한글은 보통 3byte, 이모지는 4byte.
 */
export function utf8Bytes(text: string): number {
  return encoder.encode(text).length
}
