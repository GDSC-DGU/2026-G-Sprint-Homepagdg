import type { Fact } from './PageHeader'

/**
 * 확인 팝업 문구 규칙 (모든 관리자 화면이 같은 말투를 쓰도록).
 *
 * 1. 제목 = 묻는 문장 하나, 무엇을 몇 개 하는지 적고 '~할까요?' 로 끝난다 ('글 3개를 삭제할까요?').
 * 2. 본문 = 누르면 생기는 일 · 되돌릴 수 있는지, ~습니다체 한두 문장. '정말' · '확실' 같은 겁주는 말은 쓰지 않는다.
 *    여러 개를 한 번에 지울 때는 이름 목록(items)을 같이 보여 준다 (다섯 개까지, 나머지는 '외 N개').
 * 3. 확인 버튼 = 누르면 일어날 일 ('글 3개 삭제하기' · '비활성화하기'). '확인' · '예' 는 쓰지 않는다.
 *    그만두는 버튼은 '닫기' (쓰던 글을 두고 나갈 때만 '계속 작성하기'). 되돌리기 어려운 일(삭제 · 발송 · 잠금 해제)은 tone 'danger'.
 * 4. 수를 세면 단위를 붙인다: 글 · 댓글 · 소식 · 프로젝트 '개', 사진 '장', 사람 '명', 메일 · 이력 '건'.
 * 5. 끝나면 토스트 한 줄로 결과를 말한다 ('글 3개를 삭제했습니다.'). 실패는 이유와 다음 행동.
 */
export interface ConfirmText {
  title: string
  body?: string
  /** 대상 이름 목록. 다섯 개까지 보이고 나머지는 '외 N개' */
  items?: readonly string[]
  /** items 를 세는 단위 (기본 '개', 사람은 '명') */
  unit?: string
  /** 누르기 전에 확인할 값 (받는 주소 등) */
  facts?: readonly Fact[]
  /** 누르면 달라지는 것이 여럿일 때 한 줄에 하나씩 */
  points?: readonly string[]
  confirmLabel: string
  /** 그만두는 버튼 (기본 '닫기') */
  cancelLabel?: string
  tone?: 'default' | 'danger'
}

/** 세는 단위 */
export const UNIT: Record<string, string> = { 글: '개', 댓글: '개', 소식: '개', 프로젝트: '개', 후기: '개', 사진: '장', 사용자: '명', 지원자: '명', 메일: '건', 템플릿: '개' }
const unitOf = (noun: string) => UNIT[noun] ?? '개'

/** '글 3개를 삭제할까요?' · 버튼 '글 3개 삭제하기' */
export function deleteConfirm(noun: string, count: number, body?: string, items?: readonly string[]): ConfirmText {
  const what = `${noun} ${count}${unitOf(noun)}`
  return { title: `${what}${objectParticle(what)} 삭제할까요?`, body, items, confirmLabel: `${what} 삭제하기`, tone: 'danger' }
}

/** 결과 토스트: '글 3개를 삭제했습니다.' */
export function doneMessage(noun: string, count: number, verb: string): string {
  const unit = unitOf(noun)
  return `${noun} ${count}${unit}${objectParticle(unit)} ${verb}했습니다.`
}

/**
 * 을/를: 앞 글자의 받침으로 고른다. 한글이 아니면(영문 · 숫자) 읽는 소리로 대강 정한다.
 * 숫자 · 영문 끝: 받침 있게 읽히는 것(0 영, 1 일, 3 삼, 6 육, 7 칠, 8 팔, L M N R)만 '을'.
 */
export function objectParticle(word: string): '을' | '를' {
  const last = word.trim().slice(-1)
  if (!last) return '를'
  const code = last.charCodeAt(0)
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 === 0 ? '를' : '을'
  return /[013678lmnrLMNR]/.test(last) ? '을' : '를'
}

/** 으로/로: 받침이 없거나 ㄹ 이면 '로'. 숫자와 영문은 읽는 소리로 ('합격으로' · '14:00으로' · '76점으로' · 'v1로') */
export function directionParticle(word: string): '으로' | '로' {
  const last = word.trim().replace(/[)\]'"]+$/, '').slice(-1)
  const code = last.charCodeAt(0)
  if (code >= 0xac00 && code <= 0xd7a3) return [0, 8].includes((code - 0xac00) % 28) ? '로' : '으로'
  return /[036mnMN]/.test(last) ? '으로' : '로'
}
