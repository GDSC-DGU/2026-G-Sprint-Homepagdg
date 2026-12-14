import type {
  ApplicantDetail,
  ApplicantHistoryEntry,
  ApplicantListQuery,
  ApplicantListResult,
  ApplicantResult,
  BulkResultResponse,
  Criteria,
  CriteriaInput,
  CriteriaSaveResult,
  FinalPassedRow,
  InterviewBoard,
  MailBatch,
  MailTarget,
  MailTemplate,
  RecruitFormBody,
  RecruitFormView,
  RegisterResult,
  ResendBody,
  ResultStage,
  TemplateInput,
} from './types'
import type { Recruitment, RecruitmentInput, RecruitmentPatch, RoundCriteria, RoundCriteriaItem, RoundForm, RoundQuestion } from './rounds'
import type { Page } from '../common/types'
import type { ApplicationDetail, ApplicationList, ApplicationListQuery, InterviewInput, ResultChangeResponse, ScoringStatus, Stage, StageResult } from './applications'
import type { MailJob, MailPreview, MailResendStarted, MailSendInput, MailSendStarted, MailTemplateKey, MailVariable, ResultMailTemplate, TestMailSent } from './mail'

/**
 * 모집 관리 저장소 (메서드 하나 = 명세서 API 하나). 주인: 2단계 모집 담당.
 * BE 끼리 부르는 API(API-ARC-015 · 026 · SYS)는 화면이 부르지 않으므로 여기 없다 (예시 저장소가 안에서 흉내 낸다).
 * 명세 API 와 다른 점: 응답에 화면이 쓰는 값을 더했다 (getForm 의 received · lockedQuestionIds, listApplicants 의 counts · failedMailIds · sending · criteriaVersion,
 * mailTargets 의 applicantIds · excludedNoInterview, mailPreview 의 to). 타입은 types.ts.
 */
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

  // ── 아래는 예전 명세(ARC). 지원자 · 메일 · 합격자 등록 화면을 RCT 로 옮길 때 지운다 ──
  // 지원폼
  /** API-ARC-001 GET /api/admin/recruit/form — 임시 저장본 우선 + 접수 수 · 수정 제한 질문 */
  getForm(): Promise<RecruitFormView>
  /** API-ARC-002 PUT /api/admin/recruit/form/draft */
  saveDraft(body: RecruitFormBody): Promise<RecruitFormView>
  /** API-ARC-003 POST /api/admin/recruit/form/publish — 평가 기준이 저장돼 있어야 게시 가능 */
  publish(body: RecruitFormBody): Promise<RecruitFormView>
  // 평가 기준
  /** API-ARC-024 GET /api/admin/recruit/criteria */
  getCriteria(): Promise<Criteria>
  /** API-ARC-025 PUT /api/admin/recruit/criteria — 배점 합계 100 일 때만, rescore 면 전체 재산정 (API-ARC-026) */
  saveCriteria(input: CriteriaInput): Promise<CriteriaSaveResult>
  // 지원자
  /** API-ARC-004 GET /api/admin/applicants?result&q&sort&page (10명) */
  listApplicants(query: ApplicantListQuery): Promise<ApplicantListResult>
  /** API-ARC-005 PATCH /api/admin/applicants/results */
  setResults(applicantIds: string[], result: ApplicantResult): Promise<BulkResultResponse>
  /** API-ARC-006 DELETE /api/admin/applicants (삭제 상태로) */
  removeApplicants(applicantIds: string[]): Promise<{ deleted: number }>
  /** API-ARC-007 GET /api/admin/applicants/{applicantId} */
  getApplicant(applicantId: string): Promise<ApplicantDetail>
  /** API-ARC-008 PATCH /api/admin/applicants/{applicantId}/result — 면접 전형의 '미정'은 서류 합격으로 돌아가기 */
  setResult(applicantId: string, body: { stage: ResultStage; result: ApplicantResult; memo: string }): Promise<ApplicantDetail>
  /** API-ARC-009 GET /api/admin/applicants/{applicantId}/history (최신순) */
  history(applicantId: string): Promise<ApplicantHistoryEntry[]>
  /** API-ARC-010 PATCH /api/admin/applicants/{applicantId}/email */
  updateEmail(applicantId: string, email: string): Promise<ApplicantDetail>
  /** API-ARC-011 POST /api/admin/applicants/{applicantId}/unlock (운영진 모두) */
  unlockResult(applicantId: string, body: { stage: ResultStage; reason: string }): Promise<ApplicantDetail>
  /** API-ARC-027 POST /api/admin/applicants/{applicantId}/rescore */
  rescore(applicantId: string): Promise<ApplicantDetail>
  // 면접 일정
  /** API-ARC-030 GET /api/admin/interviews?from&to (KST 'YYYY-MM-DD') */
  interviews(range: { from: string; to: string }): Promise<InterviewBoard>
  /** API-ARC-031 PUT /api/admin/applicants/{applicantId}/interview */
  saveInterview(applicantId: string, body: { startAt: string; interviewerIds: string[]; place?: string }): Promise<ApplicantDetail>
  // 메일
  /** API-ARC-012 GET /api/admin/mail/targets?excludeSent */
  mailTargets(excludeSent: boolean): Promise<MailTarget[]>
  /** API-ARC-013 GET /api/admin/mail/preview?templateId&applicantId (없으면 예시 값) */
  mailPreview(templateId: string, applicantId?: string): Promise<{ subject: string; body: string; to: string | null }>
  /** API-ARC-014 POST /api/admin/mail/batches — 만들고 바로 돌려준다 (status 'sending'), 처리는 이어서 */
  sendBatch(body: { targets: { result: ApplicantResult; templateId: string }[]; excludeSent: boolean }): Promise<MailBatch>
  /** API-ARC-016 GET /api/admin/mail/batches/{batchId} */
  getBatch(batchId: string): Promise<MailBatch>
  /** API-ARC-017 POST /api/admin/mail/resend — batchId 가 있으면 그 작업의 실패 건을 다시 (결과 갱신), 없으면 새 작업 */
  resend(body: ResendBody): Promise<MailBatch>
  // 템플릿
  /** API-ARC-019 GET /api/admin/mail/templates */
  listTemplates(): Promise<MailTemplate[]>
  /** API-ARC-020 GET /api/admin/mail/templates/{templateId} */
  getTemplate(templateId: string): Promise<MailTemplate>
  /** API-ARC-021 POST /api/admin/mail/templates */
  createTemplate(input: TemplateInput): Promise<MailTemplate>
  /** API-ARC-022 PUT /api/admin/mail/templates/{templateId} */
  saveTemplate(templateId: string, input: TemplateInput): Promise<MailTemplate>
  /** API-ARC-023 POST /api/admin/mail/templates/{templateId}/test — 로그인한 운영진 이메일로 */
  sendTestMail(templateId: string): Promise<{ to: string; subject: string }>
  // 최종 합격자 사용자 등록
  /** API-ARC-028 GET /api/admin/applicants/final-passed */
  finalPassed(): Promise<FinalPassedRow[]>
  /** API-ARC-029 POST /api/admin/users/bulk */
  registerFinalPassed(body: { applicantIds: string[]; generation: number }): Promise<RegisterResult>
}
