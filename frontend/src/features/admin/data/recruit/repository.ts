import type { Page } from '../common/types'
import type { Recruitment, RecruitmentInput, RecruitmentPatch, RoundCriteria, RoundCriteriaItem, RoundForm, RoundQuestion } from './rounds'
import type { ApplicationDetail, ApplicationList, ApplicationListQuery, InterviewInput, RegisterResponse, ResultChangeResponse, ScoringStatus, Stage, StageResult } from './applications'
import type { MailJob, MailPreview, MailResendStarted, MailSendInput, MailSendStarted, MailTemplateKey, MailVariable, ResultMailTemplate, TestMailSent } from './mail'

/**
 * 모집 관리 저장소 (메서드 하나 = 명세서 API 하나, API-RCT). 주인: 2단계 모집 담당.
 * BE 끼리 부르는 API(채점 RCT-028 · 메일 한 건 RCT-029 · 일일 작업 RCT-030)는 화면이 부르지 않으므로 여기 없다 (예시 저장소가 안에서 흉내 낸다).
 * 명세 API 와 다른 점: 응답에 화면이 쓰는 값을 더했다 (listApplications 의 lock · registered, getApplication 의 locks · criteriaVersion · registered,
 * previewResultMails 의 previews.sampleName). 각 타입 주석에 적었다.
 */
/** 지원자 심사 (014~021 · 027 · 032 · 033). 저장소마다 파일을 나눈 부분: applicationsMock.ts · httpApplications.ts */
export type ApplicationMethods = Pick<
  RecruitRepository,
  'listApplications' | 'getApplication' | 'deleteApplication' | 'saveReview' | 'changeResults' | 'setStageLock' | 'setInterview' | 'rescoreApplication' | 'updateApplicantEmail' | 'registerMembers'
>

/** 메일 문구와 결과 메일 (022~026 · 034). 나눈 부분: mailMock.ts · httpMails.ts */
export type MailMethods = Pick<RecruitRepository, 'listMailTemplates' | 'saveMailTemplate' | 'sendMailTemplateTest' | 'previewResultMails' | 'sendResultMails' | 'getMailJob' | 'resendMailJob'>

export interface RecruitRepository {
  // 모집 회차 (API-RCT-006~008)
  /** API-RCT-006 GET /api/v1/admin/recruitments — 최신 기수 순 */
  listRecruitments(): Promise<Page<Recruitment>>
  /** API-RCT-007 POST /api/v1/admin/recruitments — 같은 기수가 있으면 409 COHORT_EXISTS */
  createRecruitment(input: RecruitmentInput): Promise<{ rid: string; cohort: number; status: Recruitment['status'] }>
  /** API-RCT-008 PATCH /api/v1/admin/recruitments/{rid} — 바꿀 칸만 · 상태 변경. 기수를 바꾸면 rid 도 바뀐다 */
  updateRecruitment(rid: string, patch: RecruitmentPatch): Promise<Recruitment>
  // 회차의 지원폼 · 평가 기준 (API-RCT-009~013)
  /** API-RCT-009 GET /api/v1/admin/recruitments/{rid}/form — 가장 최근 버전 */
  getRoundForm(rid: string): Promise<RoundForm>
  /** API-RCT-010 PUT /api/v1/admin/recruitments/{rid}/form — 새 버전으로 저장 (게시 전에는 지원자에게 보이지 않는다) */
  saveRoundForm(rid: string, questions: RoundQuestion[]): Promise<{ version: number; status: RoundForm['status'] }>
  /** API-RCT-011 POST /api/v1/admin/recruitments/{rid}/form/publish — 평가 기준이 없거나 없는 문항을 참조하면 409 */
  publishRoundForm(rid: string, version: number): Promise<{ publishedVersion: number }>
  /** API-RCT-012 GET /api/v1/admin/recruitments/{rid}/criteria */
  getRoundCriteria(rid: string): Promise<RoundCriteria>
  /** API-RCT-013 PUT /api/v1/admin/recruitments/{rid}/criteria — 가중치 합 100. needsRescore: 이전 버전으로 채점된 지원서 수 */
  saveRoundCriteria(rid: string, items: RoundCriteriaItem[]): Promise<{ version: number; needsRescore: number }>

  // 지원서 (API-RCT-014~021 · 032 · 033)
  /** API-RCT-015 GET /api/v1/admin/recruitments/{rid}/applications — 기본 제출일 최신순 10건, 삭제 제외. 학번은 가림 */
  listApplications(rid: string, query: ApplicationListQuery): Promise<ApplicationList>
  /** API-RCT-016 GET /api/v1/admin/applications/{aid} — 원본 개인정보 · 응답 · 채점 · 전형 · 검토 · 이력 */
  getApplication(aid: string): Promise<ApplicationDetail>
  /** API-RCT-033 DELETE /api/v1/admin/applications/{aid} { reason } — 합격자 등록까지 끝났으면 409 */
  deleteApplication(aid: string, reason: string): Promise<void>
  /** API-RCT-018 PATCH /api/v1/admin/applications/{aid}/review — 본인 메모 · 운영진 점수(0~100) */
  saveReview(aid: string, body: { memo: string; manualScore: number | null }): Promise<{ aid: string; updatedAt: string }>
  /** API-RCT-019 PATCH /api/v1/admin/recruitments/{rid}/results — 전형 결과 일괄 변경 (최대 500건, 제외 사유와 함께) */
  changeResults(rid: string, stage: Stage, changes: { aid: string; result: StageResult }[]): Promise<ResultChangeResponse>
  /** API-RCT-020 PUT /api/v1/admin/recruitments/{rid}/stages/{stage}/lock — 확정(미정이 남으면 409) · 해제(사유 필수) */
  setStageLock(rid: string, stage: Stage, body: { locked: boolean; reason?: string }): Promise<{ stage: Stage; locked: boolean; lockedAt: string | null; lockedBy: string | null }>
  /** API-RCT-021 PUT /api/v1/admin/applications/{aid}/interview — 10분 단위, 면접관 활성 운영진 1명 이상, 겹치면 409 */
  setInterview(aid: string, input: InterviewInput): Promise<{ aid: string; interviewAt: string; noticeRequired: boolean }>
  /** API-RCT-014 POST /api/v1/admin/applications/{aid}/rescore — 채점 중 · 서류 전형 확정 후 · 평가 기준 미저장이면 409 */
  rescoreApplication(aid: string): Promise<{ aid: string; scoringStatus: ScoringStatus; criteriaVersion: number }>
  /** API-RCT-032 PATCH /api/v1/admin/applications/{aid}/applicant-email — 같은 회차의 다른 지원서 이메일이면 409 */
  updateApplicantEmail(aid: string, email: string): Promise<{ aid: string; email: string; updatedAt: string }>

  // 결과 메일 (F-RCT-008 · 009)
  /** API-RCT-022 GET /api/v1/admin/mail-templates — 템플릿 4개 · 쓸 수 있는 변수 */
  listMailTemplates(): Promise<{ templates: ResultMailTemplate[]; variables: MailVariable[] }>
  /** API-RCT-023 PUT /api/v1/admin/mail-templates/{key} — 버전이 오른다. 없는 변수 · 그 템플릿에서 못 쓰는 변수면 400 */
  saveMailTemplate(key: MailTemplateKey, body: { subject: string; bodyMarkdown: string }): Promise<{ key: MailTemplateKey; version: number }>
  /** API-RCT-034 POST /api/v1/admin/mail-templates/{key}/test — 로그인한 운영진 주소로 (예시 값으로 채움) */
  sendMailTemplateTest(key: MailTemplateKey): Promise<TestMailSent>
  /** API-RCT-024 POST /api/v1/admin/recruitments/{rid}/mails { dryRun: true } — 대상 수 · 제외 · 미리보기. 전형 미확정 · 최종 합격자 회원 등록 전이면 409 */
  previewResultMails(rid: string, body: MailSendInput): Promise<MailPreview>
  /** API-RCT-024 같은 주소 { dryRun: false } — 발송 작업 만들기 (202) */
  sendResultMails(rid: string, body: MailSendInput): Promise<MailSendStarted>
  /** API-RCT-025 GET /api/v1/admin/mail-jobs/{jobId} — 진행 상황 · 실패 목록 */
  getMailJob(jobId: string): Promise<MailJob>
  /** API-RCT-026 POST /api/v1/admin/mail-jobs/{jobId}/resend — 실패한 사람만 (aids 없으면 실패 전체) */
  resendMailJob(jobId: string, aids?: string[]): Promise<MailResendStarted>

  // 합격자 등록 (F-RCT-010)
  /** API-RCT-027 POST /api/v1/admin/recruitments/{rid}/members — 최종 합격자를 일반 회원으로 (같은 학번 · 이메일은 이미 회원). 면접 전형 미확정이면 409 */
  registerMembers(rid: string, aids: 'ALL_FINAL_PASS' | string[]): Promise<RegisterResponse>
}
