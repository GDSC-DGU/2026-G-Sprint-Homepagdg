import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState, type RefObject } from 'react'
import { useAdminActor } from '../auth/authContext'
import { adminKeys, adminMeKey, errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import { maskStudentId } from '../data/common/mask'
import { ROLE_LABEL, type Role } from '../data/common/types'
import { canChangeRole } from '../data/permissions'
import { COHORTS, CURRENT_COHORT, INVITATION_HOURS } from '../data/users/rules'
import type { UserDetail, UserRow } from '../data/users/types'
import { Button, Checkbox, Dialog, RadioGroup, SelectField, StatusBadge, TextField, focusFirstInvalid, hasErrors } from '../ui'
import { IconAlert, IconErrorMark } from '../ui/icons'
import { ActiveBadge, GoogleLinkBadge } from './badges'
import { asTarget, mailFailedHint, ROLE_GUIDE, ROLE_OPTIONS } from './display'
import { digitsOnly, toUserInput, validateUserForm, type UserFormErrors, type UserFormValues } from './form'
import { MailPreview } from './MailPreview'
import s from './users.module.css'

export type UserFormTarget = { mode: 'add' } | { mode: 'edit'; user: UserRow }

/** 팝업을 닫으며 목록에 알릴 결과 (목록이 토스트로 보여 주고, 그 행으로 초점을 지킨다) */
export interface UserFormDone {
  message: string
  tone: 'success' | 'error' | 'info'
  userId: string
}

/** 추가한 뒤 결과 단계에 보여 줄 것 */
interface Added {
  values: UserFormValues
  sent: boolean
  expiresAt: string
}

const EMPTY: UserFormValues = { name: '', studentId: '', email: '', role: 'GENERAL', cohort: String(CURRENT_COHORT) }

const fromDetail = (d: UserDetail): UserFormValues => ({ name: d.name, studentId: d.studentId, email: d.email, role: d.role, cohort: String(d.cohort) })

/**
 * 사용자 추가 · 수정 팝업 (P-AMB-02, F-AUTH-008).
 * - 추가 (API-AUTH-010): 이름 · 학번 · 이메일 · 관리 유형(기본 일반 회원) · 기수. 활성 · Google 연결 대기로 만들고 초대 메일(72시간 · 1회용 링크)을 보낸다.
 *   메일이 실패해도 등록은 그대로이고 목록의 [초대 메일 재발송]으로 다시 보낸다. 결과 단계에서 [계속 추가].
 * - 수정 (API-AUTH-009 · 011): 학번은 전체를 보여 주고 바꿀 수 없다. 관리 유형을 바꾸면 그 사람의 로그인이 해제된다.
 *   활성 운영진이 0명이 되는 변경은 막는다. 연결 대기 중에 이메일을 바꾸면 새 주소로 초대 메일을 다시 보낼 수 있다.
 * 활성 · 비활성은 목록의 선택 버튼으로 바꾼다 (API-AUTH-012).
 */
export function UserFormDialog({ target, open, activeAdmins, onClose, onDone }: { target: UserFormTarget; open: boolean; activeAdmins: number; onClose: () => void; onDone: (done: UserFormDone) => void }) {
  const repos = useAdminRepos()
  const actor = useAdminActor()
  const queryClient = useQueryClient()
  const uid = useId()
  const editId = target.mode === 'edit' ? target.user.userId : null
  const detailQuery = useQuery({ queryKey: adminKeys.section('users', 'detail', editId), queryFn: () => repos.users.get(editId!), enabled: !!editId })
  const detail = detailQuery.data

  const [values, setValues] = useState<UserFormValues>(EMPTY)
  const [initFor, setInitFor] = useState<string | null>(null)
  // 수정: 처음 받은 값으로 칸을 채운다 (그 뒤 다시 불러와도 쓰던 값은 그대로)
  if (detail && initFor !== detail.userId) {
    setInitFor(detail.userId)
    setValues(fromDetail(detail))
  }

  const [errors, setErrors] = useState<UserFormErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [resendAfter, setResendAfter] = useState(true)
  const [added, setAdded] = useState<Added | null>(null)
  const [announce, setAnnounce] = useState('')

  const bodyRef = useRef<HTMLDivElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)

  const isEdit = target.mode === 'edit'
  const isMe = !!detail && detail.userId === actor.id
  const roleChanged = !!detail && values.role !== detail.role
  const emailChanged = !!detail && values.email.trim() !== detail.email
  const canResendAfter = !!detail && emailChanged && !detail.googleConnected && detail.isActive

  const set = <K extends keyof UserFormValues>(key: K, value: UserFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  // ── 관리 유형 선택지: 활성 운영진이 0명이 되는 변경은 막고 이유를 도움말에 (F-AUTH-007 5) ──
  const roleChoices = ROLE_OPTIONS.map((r) => {
    const d = isEdit && detail ? canChangeRole(asTarget(detail), r, activeAdmins) : { allowed: !isEdit, reason: '' }
    return { value: r, label: ROLE_LABEL[r], disabled: !d.allowed, reason: d.allowed ? null : d.reason }
  })
  const roleHelp = roleChoices.find((c) => c.disabled && c.reason)?.reason ?? `${ROLE_LABEL[values.role]}: ${ROLE_GUIDE[values.role]}`

  const showErrors = (errs: UserFormErrors) => {
    setErrors(errs)
    requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
  }
  const applyError = (e: unknown) => {
    if (isAdminRepoError(e) && e.fields) showErrors(e.fields as UserFormErrors)
    else setFormError(errorMessage(e))
  }

  // ── 저장 ──
  const submit = async () => {
    if (saving || added) return
    setFormError(null)
    const errs = validateUserForm(values, isEdit ? 'edit' : 'add')
    if (hasErrors(errs)) return showErrors(errs)
    setSaving(true)
    try {
      if (!isEdit) {
        const r = await repos.users.create(toUserInput(values))
        setAdded({ values, sent: r.invitationEmailSent, expiresAt: new Date(Date.now() + INVITATION_HOURS * 3_600_000).toISOString() })
        setAnnounce(`${values.name.trim()} 사용자를 추가했습니다. 초대 메일 ${r.invitationEmailSent ? '발송 완료' : '발송 실패'}.`)
        requestAnimationFrame(() => doneRef.current?.focus())
        return
      }
      if (!detail) return
      const input = toUserInput(values)
      const patch = {
        ...(input.name !== detail.name ? { name: input.name } : {}),
        ...(emailChanged ? { email: input.email } : {}),
        ...(input.role !== detail.role ? { role: input.role } : {}),
        ...(input.cohort !== detail.cohort ? { cohort: input.cohort } : {}),
      }
      if (!Object.keys(patch).length) return onDone({ message: '바뀐 내용이 없어 저장하지 않았습니다.', tone: 'info', userId: detail.userId })
      const saved = await repos.users.update(detail.userId, patch)
      // 내 관리 유형을 바꿨으면 관리자 화면의 '나'를 다시 읽는다 (일반 회원이면 관리자 화면에서 나간다)
      if (isMe && roleChanged) void queryClient.invalidateQueries({ queryKey: adminMeKey })

      let note = roleChanged ? ` 관리 유형을 ${ROLE_LABEL[detail.role]}에서 ${ROLE_LABEL[saved.role]}으로 바꿔 로그인을 해제했습니다.` : ''
      let tone: UserFormDone['tone'] = 'success'
      if (canResendAfter && resendAfter) {
        try {
          await repos.users.resendInvitation(detail.userId)
          note += ' 새 이메일로 초대 메일을 보냈습니다.'
        } catch (e) {
          note += ` 초대 메일은 보내지 못했습니다. ${errorMessage(e)}`
          tone = 'error'
        }
      }
      onDone({ message: `${saved.name}의 정보를 저장했습니다.${note}`, tone, userId: detail.userId })
    } catch (e) {
      applyError(e)
    } finally {
      setSaving(false)
    }
  }

  const addAnother = () => {
    setAdded(null)
    setAnnounce('')
    setValues(EMPTY)
    setErrors({})
    setFormError(null)
    requestAnimationFrame(() => nameRef.current?.focus())
  }

  // ── 그리기 ──
  const title = added ? '사용자를 추가했습니다' : isEdit ? '사용자 정보 수정' : '사용자 추가'
  const description = added
    ? undefined
    : isEdit
      ? '학번은 바꿀 수 없습니다. 관리 유형을 바꾸면 변경 이력에 남습니다.'
      : '이름 · 학번 · 이메일 · 관리 유형 · 기수를 입력하면 계정을 만들고, 입력한 이메일로 Google 계정 연결 초대 메일을 보냅니다.'

  const footer = added ? (
    <>
      <Button variant="secondary" onClick={addAnother}>
        계속 추가
      </Button>
      <Button onClick={onClose}>닫기</Button>
    </>
  ) : (
    <>
      <Button variant="secondary" onClick={onClose} disabled={saving}>
        취소
      </Button>
      <Button type="submit" busy={saving} disabled={isEdit && !detail}>
        {isEdit ? '저장' : '추가'}
      </Button>
    </>
  )

  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} size="md" onSubmit={() => void submit()} footer={footer}>
      <div ref={bodyRef} className={s.form}>
        {/* 결과 알림: 폼 → 결과로 바뀌어도 이 칸은 그대로라 화면 읽기가 읽는다 */}
        <p className="visually-hidden" role="status">
          {announce}
        </p>
        {added ? (
          <AddedView added={added} doneRef={doneRef} />
        ) : isEdit && !detail ? (
          detailQuery.isError ? (
            <div className={s.inlineError} role="alert">
              <IconErrorMark />
              <span>{errorMessage(detailQuery.error)}</span>
              <Button variant="secondary" size="xs" onClick={() => void detailQuery.refetch()}>
                다시 불러오기
              </Button>
            </div>
          ) : (
            <p className={s.loadingLine} role="status">
              사용자 정보를 불러오는 중입니다
            </p>
          )
        ) : (
          <>
            {formError && (
              <p className={s.inlineError} role="alert">
                <IconErrorMark />
                <span>{formError}</span>
              </p>
            )}
            {detail && (
              <dl className={s.summaryFacts}>
                <div>
                  <dt>Google 계정</dt>
                  <dd>
                    <GoogleLinkBadge row={detail} />
                  </dd>
                </div>
                <div>
                  <dt>상태</dt>
                  <dd>
                    <ActiveBadge isActive={detail.isActive} />
                  </dd>
                </div>
              </dl>
            )}

            <div className={s.grid2}>
              <TextField ref={nameRef} label="이름" required value={values.name} onChange={(e) => set('name', e.target.value)} error={errors.name} autoComplete="off" />
              {isEdit ? (
                <TextField label="학번" value={values.studentId} readOnly help="학번은 바꿀 수 없습니다." className={s.numField} />
              ) : (
                <TextField
                  label="학번"
                  required
                  inputMode="numeric"
                  autoComplete="off"
                  value={values.studentId}
                  onChange={(e) => set('studentId', digitsOnly(e.target.value))}
                  error={errors.studentId}
                  help="숫자 10자리 · 추가한 뒤에는 바꿀 수 없습니다."
                  className={s.numField}
                />
              )}
            </div>

            <TextField
              label="이메일"
              required
              type="email"
              autoComplete="off"
              value={values.email}
              onChange={(e) => set('email', e.target.value)}
              error={errors.email}
              help={isEdit ? '연락용 주소입니다. 로그인은 연결한 Google 계정으로 합니다.' : '초대 메일을 이 주소로 보냅니다. 학교 메일이 아니어도 됩니다.'}
            />
            {canResendAfter && (
              <Checkbox
                label="저장하면서 새 이메일로 초대 메일 다시 보내기"
                description={`이전 링크는 더 이상 쓸 수 없고, 새 링크는 ${INVITATION_HOURS}시간 동안 한 번만 쓸 수 있습니다.`}
                checked={resendAfter}
                onChange={(e) => setResendAfter(e.target.checked)}
              />
            )}

            <div className={s.grid2}>
              <RadioGroup<Role>
                legend="관리 유형"
                name={`${uid}-role`}
                required
                options={roleChoices.map(({ value, label, disabled }) => ({ value, label, disabled }))}
                value={values.role}
                onChange={(r) => set('role', r)}
                help={roleHelp}
              />
              <SelectField
                label="기수"
                required
                options={COHORTS.map((g) => ({ value: String(g), label: `${g}기` }))}
                placeholder="기수 선택"
                value={values.cohort}
                onChange={(e) => set('cohort', e.target.value)}
                error={errors.cohort}
              />
            </div>

            {roleChanged && (
              <p className={s.warn}>
                <IconAlert />
                <span>
                  {isMe && values.role === 'GENERAL'
                    ? '내 관리 유형을 일반 회원으로 바꾸면 저장하는 즉시 관리자 화면에서 나갑니다.'
                    : `관리 유형을 바꾸면 ${detail?.name}의 로그인이 해제됩니다. 다시 로그인하면 바뀐 권한으로 들어옵니다.`}
                </span>
              </p>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}

/** 추가한 뒤: 발송 결과 · 보낸 메일 */
function AddedView({ added, doneRef }: { added: Added; doneRef: RefObject<HTMLDivElement | null> }) {
  const { values: v, sent } = added
  return (
    <div ref={doneRef} tabIndex={-1} className={s.done}>
      <p className={s.doneLead}>
        <strong>{v.name.trim()}</strong>
        <span className="num"> ({maskStudentId(v.studentId)})</span> 사용자를 추가했습니다. {ROLE_LABEL[v.role]} · {v.cohort}기 · Google 계정 연결 대기
      </p>
      <p className={s.mailLine}>
        {sent ? (
          <>
            <StatusBadge tone="success">발송 완료</StatusBadge>
            <span>
              초대 메일을 {v.email.trim()} 주소로 보냈습니다. 링크는 {INVITATION_HOURS}시간 동안 한 번만 쓸 수 있습니다.
            </span>
          </>
        ) : (
          <>
            <StatusBadge tone="danger">발송 실패</StatusBadge>
            <span>초대 메일을 보내지 못했습니다. {mailFailedHint}</span>
          </>
        )}
      </p>
      {sent && <MailPreview to={v.email.trim()} name={v.name.trim()} studentId={v.studentId} expiresAt={added.expiresAt} />}
    </div>
  )
}
