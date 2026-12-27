import type { RoundRecord } from './rounds'
import type { Application } from './applications'
import type { MailJobRecord, ResultMailTemplate } from './mail'

/**
 * 모집 관리 데이터 (store 의 recruit 칸). 명세는 API-RCT (모집 회차 · 지원폼 · 평가 기준 · 지원서 · 결과 메일 · 합격자 등록).
 * 타입은 칸마다 따로: rounds.ts (회차 · 지원폼 · 평가 기준) · applications.ts (지원서) · mail.ts (결과 메일).
 */
export interface RecruitState {
  /** 모집 회차 (API-RCT-006~013, 전형 확정 상태 포함) */
  rounds: RoundRecord[]
  /** 지원서 (API-RCT-014~021 · 027 · 032 · 033) */
  applications: Application[]
  /** 결과 메일 템플릿 4개 · 발송 작업 (API-RCT-022~026) */
  mailTemplates: ResultMailTemplate[]
  mailJobs: MailJobRecord[]
}
