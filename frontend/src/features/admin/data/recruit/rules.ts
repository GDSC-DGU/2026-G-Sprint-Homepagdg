import { sampleOnly } from '../../sample'
import type { IsoTime } from '../common/types'

/**
 * 모집 관리 공통 표기. 규칙은 칸마다: rounds.ts (회차 · 지원폼 · 평가 기준) · applications.ts (지원서 · 결과 · 면접) · mail.ts (결과 메일).
 */

/** AI 채점 모델 이름 (점수 패널에 보임) */
export const SCORING_MODEL = `Vertex AI Gemini${sampleOnly(' (예시 · 모델 미정)')}`

const KST = 9 * 3_600_000
const WEEKDAYS = '일월화수목금토'

/** '2026.10.23 (금)' */
export function kstDay(iso: IsoTime): string {
  const t = new Date(Date.parse(iso) + KST)
  return `${t.getUTCFullYear()}.${String(t.getUTCMonth() + 1).padStart(2, '0')}.${String(t.getUTCDate()).padStart(2, '0')} (${WEEKDAYS[t.getUTCDay()]})`
}

/** '2026.10.23 (금) 14:00' (명세 {{interviewAt}} 예) */
export function kstDateTime(iso: IsoTime): string {
  const t = new Date(Date.parse(iso) + KST)
  return `${kstDay(iso)} ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`
}
