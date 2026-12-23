import type { ReactNode } from 'react'
import s from './layout.module.css'

/**
 * 수정한 내용이 있을 때만 화면 아래에 붙는 줄: 알림 한 문장 | 저장 버튼. 긴 편집 화면(지원서 질문 · 평가 기준 · 메일 문구)에서 쓴다.
 *   {dirty && <SaveBar><Button busy={saving} onClick={save}>평가 기준 저장하기</Button></SaveBar>}
 * 이 줄이 있는 동안 알림(토스트)은 그 위로 올라간다 (overlay.module.css).
 */
export function SaveBar({ message = '수정한 내용을 저장해 주세요.', children }: { message?: string; children: ReactNode }) {
  return (
    <>
      <div className={s.saveSpace} aria-hidden="true" />
      <div className={s.saveBar} role="region" aria-label="저장하지 않은 내용" data-save-bar="">
        <div>
          <p>{message}</p>
          <div className={s.saveActions}>{children}</div>
        </div>
      </div>
    </>
  )
}
