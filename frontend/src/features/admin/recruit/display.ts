import type { StageResult } from '../data/recruit/applications'
import type { BadgeTone } from '../ui'

export const RESULT_TONE: Record<StageResult, BadgeTone> = { PENDING: 'pending', PASS: 'success', FAIL: 'danger' }

/** 이름 나열: 열 명까지, 나머지는 '외 N명' */
const NAMES_SHOWN = 10
export function nameList(names: readonly string[]): string {
  const head = names.slice(0, NAMES_SHOWN).join(', ')
  return names.length > NAMES_SHOWN ? `${head}\u00a0외\u00a0${names.length - NAMES_SHOWN}명` : head
}
