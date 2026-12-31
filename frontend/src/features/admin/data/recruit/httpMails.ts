import { notReady } from '../common/errors'
import { COMMON_ERRORS, inOurWords, seg, type AdminCall, type KnownErrors } from '../common/http'
import { MAIL_TEMPLATE_KEYS, type MailJob, type MailPreview, type MailResendStarted, type MailSendStarted, type MailTemplateKey, type MailVariable, type ResultMailTemplate, type TestMailSent } from './mail'
import type { MailMethods } from './repository'

/**
 * 메일 문구와 결과 메일의 실제 서버 구현 (VITE_ADMIN_MAILS=live). 명세: docs/api/openapi.yaml RCT-022~026 · 034.
 * 모집 저장소(httpRepository.ts)가 섞어 쓴다. 예시 구현은 mailMock.ts. 켜면 지원자에게 진짜 메일이 간다.
 */

const NO_TEMPLATE = '저장한 메일 문구가 없습니다. 문구를 먼저 저장해 주세요.'
const MAIL_OFF = '동아리 Gmail 계정 연결이 끊겼습니다. 개발 담당자에게 다시 연결해 달라고 요청해 주세요.'

/** 아직 저장한 적 없는 메일 (서버가 주지 않은 종류). 운영진이 첫 문구를 쓸 수 있게 빈 칸으로 보인다 */
const blank = (key: MailTemplateKey): ResultMailTemplate => ({ key, subject: '', bodyMarkdown: '', version: 0, updatedAt: null })

export function createHttpMailMethods(call: AdminCall, { change }: { change: <T>(run: Promise<T>) => Promise<T> }): MailMethods {
  const knowing = (known: KnownErrors = {}) => inOurWords(call, { ...COMMON_ERRORS, ...known })
  const onSend = knowing({
    STAGE_NOT_CONFIRMED: { message: '결과를 먼저 확정해 주세요.' },
    MEMBERS_NOT_REGISTERED: { message: '최종 합격자를 회원으로 먼저 등록해 주세요.' },
  })
  const onJob = knowing({ NOT_FOUND: { message: '발송 작업을 찾을 수 없습니다.' } })

  return {
    listMailTemplates: async () => {
      const d = await knowing()<{ templates: ResultMailTemplate[]; variables: MailVariable[] }>('GET', '/mail-templates')
      return { templates: MAIL_TEMPLATE_KEYS.map((key) => d.templates.find((t) => t.key === key) ?? blank(key)), variables: d.variables }
    },

    saveMailTemplate: (key, { subject, bodyMarkdown }) =>
      change(
        knowing({
          UNKNOWN_VARIABLE: { message: '사용할 수 없는 자동 입력 항목이 있습니다. 화면에 있는 항목만 사용해 주세요.' },
          VALIDATION_FAILED: { message: '입력한 내용을 확인해 주세요.' },
        })<{ key: MailTemplateKey; version: number }>('PUT', `/mail-templates/${key}`, { subject, bodyMarkdown }),
      ),

    sendMailTemplateTest: (key) =>
      knowing({
        NOT_FOUND: { message: NO_TEMPLATE },
        // MAIL_SEND_FAILED 는 서버 문장 그대로: 발송 실패인지, 내 계정에 등록된 이메일이 없는지를 문장으로만 알려 준다
        MAIL_AUTH_FAILED: { message: MAIL_OFF },
      })<TestMailSent>('POST', `/mail-templates/${key}/test`, {}),

    previewResultMails: async (rid, { stage, targets }) => {
      const d = await onSend<Omit<MailPreview, 'quotaWarning'> & Partial<Pick<MailPreview, 'quotaWarning'>>>('POST', `/recruitments/${seg(rid)}/mails`, { stage, targets, dryRun: true })
      return { ...d, quotaWarning: d.quotaWarning ?? null }
    },

    sendResultMails: (rid, { stage, targets }) => onSend<MailSendStarted>('POST', `/recruitments/${seg(rid)}/mails`, { stage, targets, dryRun: false }),

    getMailJob: (jobId) => onJob<MailJob>('GET', `/mail-jobs/${seg(jobId)}`),

    resendMailJob: (jobId, aids) => onJob<MailResendStarted>('POST', `/mail-jobs/${seg(jobId)}/resend`, aids ? { aids } : {}),
  }
}

/** 메일 API 를 켜기 전 */
export const mailsNotReady: MailMethods = {
  listMailTemplates: async () => notReady('API-RCT-022'),
  saveMailTemplate: async () => notReady('API-RCT-023'),
  sendMailTemplateTest: async () => notReady('API-RCT-034'),
  previewResultMails: async () => notReady('API-RCT-024'),
  sendResultMails: async () => notReady('API-RCT-024'),
  getMailJob: async () => notReady('API-RCT-025'),
  resendMailJob: async () => notReady('API-RCT-026'),
}
