import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { useAuth } from '@/features/auth/authContext'
import { useMyUserId } from '../auth/authContext'
import { leaveConfirm } from '../boards/useLeaveGuard'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { maskStudentId } from '../data/common/mask'
import { ROLE_LABEL, type Role } from '../data/common/types'
import { adminKeys, adminMeKey } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_USERS_LIVE } from '../sample'
import { invitationMailContent } from '../data/users/mail'
import { COHORTS } from '../data/users/rules'
import type { UserRow } from '../data/users/types'
import { Button, Callout, Checkbox, Dialog, Facts, RadioGroup, TextField, focusFirstInvalid, hasErrors, useConfirm } from '../ui'
import { LINK_LIFE, MAIL_FAILED, ROLE_CHOICES, statusConfirm, statusDone, unlinkConfirm } from './display'
import { digitsOnly, emptyUserForm, fromUserRow, toUserInput, userChanged, userPatch, validateUserForm, type UserFormErrors, type UserFormValues } from './form'
import type { MailState } from './hooks'
import s from './users.module.css'

/** 판이 저장하고 닫히며 목록에 알릴 것. failed 면 토스트를 실패로 보여 준다 */
export interface UserSaved {
  message: string
  failed?: boolean
}

interface Props {
  /** null 이면 추가 */
  user: UserRow | null
  /** 이 화면에서 보낸 초대 메일의 결과 (수정할 때) */
  mail?: MailState
  onMail: (userId: string, state: MailState | undefined) => void
  onClose: () => void
  onSaved: (saved: UserSaved) => void
}

/**
 * 사용자 추가 · 수정 (P-AMB-02, F-AUTH-008). 목록 오른쪽에 뜨는 판.
 * - 추가 (API-AUTH-010): 이름 · 학번 · 이메일 · 유형(기본 일반 회원) · 기수. 저장하면 초대 메일(72시간 · 1회용 링크)을 보내고 결과를 보여 준다.
 *   메일이 실패해도 등록은 그대로다
 * - 수정 (API-AUTH-011): 바뀐 칸만 보낸다. 학번은 바꿀 수 없고, 유형을 바꾸면 그 사람은 로그아웃된다. 내 유형은 다른 운영진이 바꾼다.
 *   연결하기 전에 이메일을 바꾸면 새 주소로 초대 메일을 다시 보낼 수 있다 (API-AUTH-006)
 * - 비활성화 · 다시 활성화(API-AUTH-012)와 Google 연결 해제(P-AMB-04, API-AUTH-007)도 여기서. 확인을 받고 바로 처리하며, 판은 열린 채로 결과를 적는다
 * 열 때마다 새로 그린다 (부르는 쪽이 열린 동안만 그린다).
 */
export function UserPanel({ user, mail, onMail, onClose, onSaved }: Props) {
  const repos = useAdminRepos()
  const myId = useMyUserId()
  const site = useAuth()
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const uid = useId()

  // 목록 한 줄로 바로 그리고, 학번 전체와 바뀐 상태는 받는 대로 바꾼다 (API-AUTH-009)
  const detail = useQuery({ queryKey: adminKeys.section('users', 'detail', user?.userId), queryFn: () => repos.users.get(user!.userId), enabled: !!user }).data
  const now = user && { ...user, ...detail }
  const isMe = user?.userId === myId
  const editing = !!user

  const [initial] = useState<UserFormValues>(() => (user ? fromUserRow(user) : emptyUserForm()))
  const [values, setValues] = useState<UserFormValues>(initial)
  const [errors, setErrors] = useState<UserFormErrors>(() => (user && mail === 'failed' ? { email: MAIL_FAILED } : {}))
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [resend, setResend] = useState(true)
  const [busy, setBusy] = useState<'save' | 'status' | 'unlink' | null>(null)
  const [added, setAdded] = useState<{ values: UserFormValues; sent: boolean } | null>(null)

  const bodyRef = useRef<HTMLDivElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const noticeRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)

  const dirty = !added && userChanged(values, initial)
  const roleChanged = values.role !== initial.role
  const emailChanged = values.email.trim() !== initial.email
  /** 저장하면서 초대 메일을 다시 보낼 수 있는지: 아직 연결하지 않았고, 주소를 바꿨거나 지난 메일이 실패했을 때 */
  const canResend = !!now && now.isActive && !now.googleConnected && (emailChanged || mail === 'failed')

  const set = <K extends keyof UserFormValues>(key: K, value: UserFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const showErrors = (found: UserFormErrors) => {
    setErrors(found)
    requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
  }

  const asking = useRef(false)
  const close = async () => {
    if (busy || asking.current) return
    if (dirty) {
      asking.current = true
      const ok = await confirm(leaveConfirm(editing, '닫기'))
      asking.current = false
      if (!ok) return
    }
    onClose()
  }

  const add = async () => {
    const r = await repos.users.create(toUserInput(values))
    onMail(r.userId, r.invitationEmailSent ? 'sent' : 'failed')
    setAdded({ values, sent: r.invitationEmailSent })
    requestAnimationFrame(() => doneRef.current?.focus())
  }

  const update = async (u: UserRow) => {
    const patch = userPatch(values, initial)
    const send = canResend && resend
    if (!patch && !send) return onClose()
    const name = values.name.trim()
    if (patch) await repos.users.update(u.userId, patch)
    // 사이드바의 내 이름도 새로 읽는다
    if (isMe && patch) void queryClient.invalidateQueries({ queryKey: adminMeKey })
    const done = patch ? `${name}의 정보를 수정했습니다. ` : ''
    if (!send) {
      // 주소를 바꿨으면 지난 실패는 옛 주소의 일이다
      if (emailChanged && mail === 'failed') onMail(u.userId, undefined)
      return onSaved({ message: done.trim() })
    }
    try {
      await repos.users.resendInvitation(u.userId)
      onMail(u.userId, 'sent')
      onSaved({ message: done ? `${done}초대 메일도 보냈습니다.` : `${name}에게 초대 메일을 다시 보냈습니다.` })
    } catch (e) {
      const bounced = isAdminRepoError(e) && e.code === 'MAIL_FAILED'
      onMail(u.userId, bounced ? 'failed' : undefined)
      onSaved({ message: `${done}${bounced ? '초대 메일은 보내지 못했습니다. 이메일 주소를 확인해 주세요.' : errorMessage(e)}`, failed: true })
    }
  }

  const submit = async () => {
    if (busy || added) return
    setFormError(null)
    setNotice(null)
    const found = validateUserForm(values, editing ? 'edit' : 'add')
    if (hasErrors(found)) return showErrors(found)
    setBusy('save')
    try {
      await (user ? update(user) : add())
    } catch (e) {
      if (isAdminRepoError(e) && e.fields) showErrors(e.fields as UserFormErrors)
      else setFormError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  /** 판 안에서 바로 하는 일 (상태 · 연결 해제): 끝나면 결과를 판 위에 적고 거기로 초점 (누른 버튼은 바뀌거나 사라진다) */
  const act = async (kind: 'status' | 'unlink', run: () => Promise<string>) => {
    setBusy(kind)
    setFormError(null)
    setNotice(null)
    try {
      setNotice(await run())
      requestAnimationFrame(() => noticeRef.current?.focus())
    } catch (e) {
      setFormError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }
  const toggleActive = async (u: UserRow) => {
    const next = !u.isActive
    if (!(await confirm(statusConfirm([u], next)))) return
    await act('status', async () => {
      await repos.users.setActive([u.userId], next)
      return statusDone([u], next)
    })
  }
  const unlink = async (u: UserRow) => {
    if (!(await confirm(unlinkConfirm(u, isMe)))) return
    await act('unlink', async () => {
      const r = await repos.users.unlinkGoogle(u.userId)
      // 실제 서버에서는 내 로그인도 그 자리에서 끝난다: 끝난 로그인으로 화면을 더 부르지 않게 홈으로
      if (isMe && ADMIN_USERS_LIVE) {
        await site.logout()
        site.notify(`Google 연결을 해제해 로그아웃되었습니다. ${r.invitationEmailSent ? '초대 메일의 링크로 다시 연결해 주세요.' : '초대 메일은 보내지 못했습니다. 다른 운영진에게 재발송을 요청해 주세요.'}`)
        return ''
      }
      onMail(u.userId, r.invitationEmailSent ? 'sent' : 'failed')
      return `${u.name}의 Google 연결을 해제${r.invitationEmailSent ? '하고 초대 메일을 보냈습니다.' : '했습니다. 초대 메일은 보내지 못했습니다. 이메일 주소를 확인해 주세요.'}`
    })
  }

  if (added)
    return (
      <Dialog
        open
        onClose={onClose}
        size="side"
        title="사용자를 추가했습니다"
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              닫기
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setAdded(null)
                setValues(emptyUserForm())
                requestAnimationFrame(() => nameRef.current?.focus())
              }}
            >
              다른 사용자 추가하기
            </Button>
          </>
        }
      >
        <div ref={doneRef} tabIndex={-1} className={s.done}>
          <Added {...added} />
        </div>
      </Dialog>
    )

  return (
    <Dialog
      open
      onClose={() => void close()}
      guarded={dirty}
      size="side"
      title={editing ? '사용자 정보 수정' : '사용자 추가'}
      initialFocus={mail === 'failed' ? emailRef : nameRef}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="ghost" onClick={() => void close()} disabled={!!busy}>
            닫기
          </Button>
          <Button type="submit" busy={busy === 'save'} disabled={!!busy && busy !== 'save'}>
            {editing ? '수정한 내용 저장하기' : '추가하고 초대 메일 보내기'}
          </Button>
        </>
      }
    >
      <div ref={bodyRef} className={s.form}>
        {formError && <Callout tone="danger">{formError}</Callout>}
        {notice && (
          <div ref={noticeRef} tabIndex={-1} className={s.notice}>
            <Callout tone="info">{notice}</Callout>
          </div>
        )}
        {now && (
          <div>
            <Facts items={[['학번', ('studentId' in now ? now.studentId : now.maskedStudentId) || '-'], !now.googleConnected && ['Google 연결', linkText(now.isActive, mail)]]} />
            <div className={s.statusRow}>
              <Facts
                items={[
                  [
                    '상태',
                    <>
                      {now.isActive ? '활성' : '비활성'}
                      {isMe && <span className={s.muted}> 내 계정은 비활성화할 수 없습니다.</span>}
                    </>,
                  ],
                ]}
              />
              {!isMe && (
                <Button variant={now.isActive ? 'dangerLine' : 'secondary'} size="xs" busy={busy === 'status'} disabled={!!busy && busy !== 'status'} onClick={() => void toggleActive(now)}>
                  {now.isActive ? '비활성화하기' : '다시 활성화하기'}
                </Button>
              )}
            </div>
          </div>
        )}

        <TextField ref={nameRef} label="이름" required value={values.name} onChange={(e) => set('name', e.target.value)} error={errors.name} autoComplete="off" />
        {!editing && (
          <TextField
            label="학번"
            required
            inputMode="numeric"
            autoComplete="off"
            value={values.studentId}
            onChange={(e) => set('studentId', digitsOnly(e.target.value))}
            error={errors.studentId}
            help="숫자 10자리입니다. 등록한 뒤에는 바꿀 수 없습니다."
          />
        )}
        <div className={s.group}>
          <TextField
            ref={emailRef}
            label="이메일"
            required
            type="email"
            autoComplete="off"
            value={values.email}
            onChange={(e) => set('email', e.target.value)}
            error={errors.email}
            help={!now ? '이 주소로 초대 메일을 보냅니다. 학교 이메일이 아니어도 됩니다.' : now.googleConnected ? '연락용 주소입니다. 로그인할 때는 연결한 Google 계정을 사용합니다.' : '이 주소로 초대 메일을 보냅니다.'}
          />
          {canResend && (
            <Checkbox
              label={emailChanged ? '새 이메일로 초대 메일 보내기' : '저장하면서 초대 메일 다시 보내기'}
              description="이전에 보낸 초대 링크는 사용할 수 없게 됩니다."
              checked={resend}
              onChange={(e) => setResend(e.target.checked)}
            />
          )}
        </div>
        {isMe ? (
          <TextField label="유형" value={ROLE_LABEL[initial.role]} readOnly help="내 유형은 다른 운영진이 바꿀 수 있습니다." />
        ) : (
          <div className={s.group}>
            <RadioGroup<Role> legend="유형" name={`${uid}-role`} look="cards" required options={ROLE_CHOICES} value={values.role} onChange={(r) => set('role', r)} error={errors.role} />
            {editing && roleChanged && <Callout>저장하면 {initial.name} 계정이 로그아웃되고, 다시 로그인할 때 바뀐 유형이 적용됩니다.</Callout>}
          </div>
        )}
        <RadioGroup legend="기수" name={`${uid}-cohort`} look="chips" required options={COHORTS.map((g) => ({ value: String(g), label: `${g}기` }))} value={values.cohort || null} onChange={(g) => set('cohort', g)} error={errors.cohort} />

        {now?.isActive && now.googleConnected && (
          <div className={s.linked}>
            <div>
              <p className={s.linkedTitle}>연결된 Google 계정</p>
              <p>{now.googleEmail}</p>
              <p className={s.note}>{isMe ? '해제하면 지금 사용 중인 내 계정도 바로 로그아웃됩니다.' : '해제하면 이 사용자는 바로 로그아웃됩니다.'}</p>
            </div>
            <Button variant="dangerLine" busy={busy === 'unlink'} disabled={!!busy && busy !== 'unlink'} onClick={() => void unlink(now)}>
              연결 해제하기
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  )
}

const linkText = (isActive: boolean, mail?: MailState) => (!isActive ? '연결 전' : mail === 'failed' ? '연결 전, 초대 메일을 보내지 못했습니다.' : '연결 대기')

/** 추가한 뒤: 등록한 값 · 메일을 보냈는지 · 보낸 메일 내용 */
function Added({ values: v, sent }: { values: UserFormValues; sent: boolean }) {
  const [open, setOpen] = useState(false)
  const mail = invitationMailContent()
  return (
    <>
      <Facts
        items={[
          ['이름', v.name.trim()],
          ['학번', maskStudentId(v.studentId)],
          ['유형, 기수', `${ROLE_LABEL[v.role]}, ${v.cohort}기`],
          ['Google 연결', sent ? '연결 대기' : '연결 전'],
        ]}
      />
      {sent ? (
        <>
          <p>
            {v.email.trim()} 주소로 초대 메일을 보냈습니다. {LINK_LIFE}
          </p>
          <div>
            <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? '메일 내용 접기' : '메일 내용 보기'}
            </Button>
          </div>
          {open && (
            <div className={s.mail}>
              <Facts
                items={[
                  ['받는 사람', v.email.trim()],
                  ['제목', mail.subject],
                ]}
              />
              <p>{mail.lines.join(' ')}</p>
            </div>
          )}
        </>
      ) : (
        <Callout tone="danger">초대 메일을 보내지 못했습니다. 목록에서 이메일을 수정하면 다시 보낼 수 있습니다.</Callout>
      )}
    </>
  )
}
