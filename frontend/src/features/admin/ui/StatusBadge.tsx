import type { ReactNode } from 'react'
import s from './layout.module.css'

/**
 * 상태 배지. 뜻은 글자가 말하고 색은 거든다 (색만 보고 알아야 하는 자리에는 쓰지 않는다). 장소색(구글 4색)은 쓰지 않는다.
 *
 * | tone    | 색     | 쓰는 곳 (예)                                         |
 * |---------|--------|------------------------------------------------------|
 * | success | 초록   | 모집 중 · 발송 완료 · 활성 · 공개 · 서류 합격 · 최종 합격 |
 * | danger  | 빨강   | 발송 실패 · 산정 실패 · 서류 불합격 · 면접 불합격       |
 * | warning | 노랑   | 링크 만료 · 면접 일정 미정                            |
 * | locked  | 검정   | 잠김 (계정 · 결과)                                    |
 * | pending · muted · neutral | 회색 | 미정 · 대기 · 비활성 · 비공개 · 분류 이름표 |
 *
 *   <StatusBadge tone="danger">발송 실패</StatusBadge>
 */
export type BadgeTone = 'success' | 'danger' | 'warning' | 'pending' | 'locked' | 'muted' | 'neutral'

export function StatusBadge({ tone, children, title }: { tone: BadgeTone; children: ReactNode; title?: string }) {
  return (
    <span className={s.badge} data-tone={tone} title={title}>
      {children}
    </span>
  )
}
