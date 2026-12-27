/**
 * 평가 가이드는 API(RCT-012 · 013)에서 한 글이다. 화면은 '높은 점수 기준'과 '낮은 점수 기준' 두 칸으로 나눠 쓰고, 저장할 때 다시 한 글로 잇는다.
 */
export interface Guide {
  high: string
  low: string
}

const HIGH = '높은 점수: '
const LOW = '낮은 점수: '
/** 한 칸의 글자 수. 이름표를 붙여 이어도 API 의 2,000자를 넘지 않는다 */
export const GUIDE_PART_MAX = 900

/** '높은 점수: … / 낮은 점수: …' (줄을 바꿔 적은 것도) → 두 칸. 이 모양이 아니면 모두 높은 점수 칸에 넣는다 (글을 잃지 않게) */
export function splitGuide(guide: string): Guide {
  const m = /^\s*높은 점수\s*:\s*([\s\S]*?)\s*(?:\/|\n)\s*낮은 점수\s*:\s*([\s\S]*)$/.exec(guide)
  return m ? { high: m[1].trim(), low: m[2].trim() } : { high: guide.trim(), low: '' }
}

export const joinGuide = ({ high, low }: Guide) => `${HIGH}${high.trim()}\n${LOW}${low.trim()}`

/** 두 칸 각각의 오류 */
export function guideErrors({ high, low }: Guide): Partial<Guide> {
  const check = (text: string, name: string) => (!text.trim() ? `${name} 점수 기준을 입력해 주세요.` : text.trim().length > GUIDE_PART_MAX ? `${GUIDE_PART_MAX}자 이내로 입력해 주세요.` : undefined)
  const h = check(high, '높은')
  const l = check(low, '낮은')
  return { ...(h && { high: h }), ...(l && { low: l }) }
}
