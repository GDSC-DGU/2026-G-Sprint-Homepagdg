import { sampleOnly } from '../sample'
import { invitationMailContent } from '../data/users/mail'
import { formatDateTimeLong } from '../ui'
import s from './users.module.css'

/** 보낸 초대 메일 내용 (F-AUTH-003). 예시 화면에서 메일 대신 보여 준다 */
export function MailPreview({ to, name, studentId, expiresAt }: { to: string; name: string; studentId: string; expiresAt: string }) {
  const mail = invitationMailContent({ name, studentId }, expiresAt)
  return (
    <details className={s.mail}>
      <summary>보낸 초대 메일 보기</summary>
      <div className={s.mailBody}>
        <dl className={s.facts}>
          <div>
            <dt>받는 주소</dt>
            <dd>{to}</dd>
          </div>
          <div>
            <dt>제목</dt>
            <dd>{mail.subject}</dd>
          </div>
        </dl>
        {mail.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p className={s.mailLink}>
          <span className={s.fakeButton}>{mail.linkLabel}</span>
          <span>
            <span className="num">{formatDateTimeLong(mail.expiresAt)}</span>까지{sampleOnly(' (예시 링크라 누를 수 없습니다)')}
          </span>
        </p>
      </div>
    </details>
  )
}
