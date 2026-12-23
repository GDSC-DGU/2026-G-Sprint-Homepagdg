import { sampleOnly } from '../sample'
import { useQuery } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { adminKeys, errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import {
  BODY_MAX,
  EXAMPLE_VALUES,
  insertAt,
  MAIL_TEMPLATE_KEYS,
  renderMail,
  SUBJECT_MAX,
  TEMPLATE_AUDIENCE,
  TEMPLATE_LABEL,
  unknownVariables,
  validateTemplate,
  variablesFor,
  type MailTemplateKey,
  type ResultMailTemplate,
} from '../data/recruit/mail'
import { screenById } from '../screens'
import { Dialog, EmptyState, PageHeader, Panel, StatusBadge, TextArea, TextField, focusFirstInvalid, formatDateTimeLong, useConfirm, useToast } from '../ui'
import { useAction, useLeaveGuard } from './hooks'
import { Button } from './badges'
import s from './recruit.module.css'

const screen = screenById('P-ARC-06')

type Draft = { subject: string; bodyMarkdown: string }
type Field = keyof Draft
const draftOf = (t: ResultMailTemplate): Draft => ({ subject: t.subject, bodyMarkdown: t.bodyMarkdown })
const kstShortDate = (iso: string) => formatDateTimeLong(iso).slice(5)

/**
 * 이메일 템플릿 (P-ARC-06, F-RCT-009, API-RCT-022 · 023 · 034).
 * 왼쪽: 템플릿 4개(서류 합격 · 서류 불합격 · 최종 합격 · 최종 불합격, 추가 · 삭제 없음). 오른쪽: 제목 · 본문(마크다운) · 변수 넣기.
 * 저장하면 버전이 오르고, 이미 시작한 발송은 그때 버전으로 보낸다. [테스트 메일]은 로그인한 운영진 주소로 예시 값을 채워 보낸다.
 */
export function MailTemplatesPage() {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const list = useQuery({ queryKey: adminKeys.section('recruit', 'mailTemplates'), queryFn: () => repos.recruit.listMailTemplates() })
  const templates = list.data?.templates

  const [selected, setSelected] = useState<MailTemplateKey>('DOC_PASS')
  const current = templates?.find((t) => t.key === selected) ?? null
  const [edit, setEdit] = useState<Draft | null>(null)
  // 고르는 템플릿 · 저장된 버전이 바뀌면 입력을 다시 채운다
  const editFor = current ? `${current.key}@${current.version}` : null
  const [seen, setSeen] = useState<string | null>(null)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  if (editFor && seen !== editFor) {
    setSeen(editFor)
    setEdit(draftOf(current!))
    setErrors({})
  }
  const [preview, setPreview] = useState(false)
  const [lastField, setLastField] = useState<Field>('bodyMarkdown')
  const subjectRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const chipsId = useId()

  const dirty = !!edit && !!current && (edit.subject !== current.subject || edit.bodyMarkdown !== current.bodyMarkdown)
  useLeaveGuard(dirty)
  const save = useAction((draft: Draft) => repos.recruit.saveMailTemplate(selected, draft))
  const test = useAction(() => repos.recruit.sendMailTemplateTest(selected))

  const choose = async (key: MailTemplateKey) => {
    if (key === selected) return
    if (dirty && !(await confirm({ title: '저장하지 않은 변경을 버릴까요?', body: `${TEMPLATE_LABEL[selected]} 템플릿에서 바꾼 내용은 사라집니다.`, confirmLabel: '버리고 이동', tone: 'danger' }))) return
    setSelected(key)
  }

  const insertVariable = (key: string) => {
    if (!edit) return
    const el = lastField === 'subject' ? subjectRef.current : bodyRef.current
    const value = edit[lastField]
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? start
    const r = insertAt(value, `{{${key}}}`, start, end)
    setEdit({ ...edit, [lastField]: r.text })
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(r.caret, r.caret)
    })
  }

  const onSave = async () => {
    if (!edit) return
    const found = validateTemplate(selected, edit)
    setErrors(found)
    if (Object.keys(found).length) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current))
      return
    }
    try {
      const r = await save.run(edit)
      toast.success(`${TEMPLATE_LABEL[r.key]} 템플릿을 v${r.version}(으)로 저장했습니다. 이미 보낸 메일은 바뀌지 않습니다.`)
    } catch (e) {
      if (isAdminRepoError(e) && e.fields) setErrors(e.fields)
      toast.error(errorMessage(e))
    }
  }

  const onTest = async () => {
    try {
      const r = await test.run()
      toast.success(`테스트 메일을 ${r.sentTo}(로그인한 운영진 계정)로 보냈습니다. 변수는 예시 값으로 채웠습니다.${sampleOnly(' 예시 화면이라 실제로 보내지 않습니다.')}`)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const vars = variablesFor(selected)

  return (
    <>
      <PageHeader title={screen.title} description={screen.summary} />

      {list.isError && !templates ? (
        <EmptyState title="템플릿을 불러오지 못했습니다." description={errorMessage(list.error)} action={<Button onClick={() => void list.refetch()}>다시 불러오기</Button>} />
      ) : !templates || !edit || !current ? (
        <p className={s.loading} role="status">
          템플릿을 불러오는 중입니다…
        </p>
      ) : (
        <div className={s.tplLayout}>
          <section className={s.tplListBox} aria-labelledby="tpl-list-title">
            <h2 id="tpl-list-title" className={s.tplListTitle}>
              결과 메일 템플릿
            </h2>
            <ul className={s.tplList}>
              {MAIL_TEMPLATE_KEYS.map((key) => {
                const t = templates.find((x) => x.key === key)
                if (!t) return null
                return (
                  <li key={key}>
                    <button type="button" className={s.tplItem} aria-current={key === selected ? 'true' : undefined} onClick={() => void choose(key)}>
                      <span className={s.tplName}>{TEMPLATE_LABEL[key]}</span>
                      <span className={s.tplStamp}>{TEMPLATE_AUDIENCE[key]}</span>
                      <span className={s.tplStamp}>
                        v{t.version} · {kstShortDate(t.updatedAt)}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          <Panel
            title={`${TEMPLATE_LABEL[selected]} 메일`}
            description={`받는 사람: ${TEMPLATE_AUDIENCE[selected]} · v${current.version} · 마지막 수정 ${formatDateTimeLong(current.updatedAt)}`}
            actions={
              dirty ? (
                <span className={s.dirty}>
                  <span aria-hidden="true">●</span> 저장하지 않은 변경
                </span>
              ) : undefined
            }
          >
            <form
              ref={formRef}
              className={s.tplForm}
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                void onSave()
              }}
            >
              <TextField
                ref={subjectRef}
                label="메일 제목"
                required
                limit={SUBJECT_MAX}
                value={edit.subject}
                error={errors.subject}
                onFocus={() => setLastField('subject')}
                onChange={(e) => setEdit({ ...edit, subject: e.target.value })}
              />
              <div className={s.chips} role="group" aria-labelledby={chipsId}>
                <p id={chipsId} className={s.chipsLabel}>
                  변수 넣기 <span className={s.muted}>· {lastField === 'subject' ? '메일 제목' : '본문'}의 커서 위치에 들어갑니다</span>
                </p>
                {vars.map((v) => (
                  <button key={v.key} type="button" className={s.chip} onMouseDown={(e) => e.preventDefault()} onClick={() => insertVariable(v.key)}>
                    {v.label} <span className={s.chipKey}>{`{{${v.key}}}`}</span>
                  </button>
                ))}
              </div>
              <TextArea
                ref={bodyRef}
                label="본문"
                required
                rows={12}
                limit={BODY_MAX}
                value={edit.bodyMarkdown}
                error={errors.bodyMarkdown}
                help={
                  selected === 'DOC_PASS'
                    ? '마크다운으로 씁니다 (**굵게**, - 목록). 면접 일시 · 장소는 지원서 상세에서 정한 면접 일정으로 바뀝니다.'
                    : selected === 'FINAL_PASS'
                      ? '마크다운으로 씁니다. 초대 링크는 회원 초대 메일로만 가니, 초대 메일에서 Google 계정을 연결하라는 안내를 남겨 두세요.'
                      : '마크다운으로 씁니다 (**굵게**, - 목록). 면접 일시 · 장소 변수는 서류 합격 메일에서만 쓸 수 있습니다.'
                }
                onFocus={() => setLastField('bodyMarkdown')}
                onChange={(e) => setEdit({ ...edit, bodyMarkdown: e.target.value })}
              />
              <div className={s.tplActions}>
                <Button variant="secondary" onClick={() => setPreview(true)}>
                  미리보기
                </Button>
                <Button variant="secondary" busy={test.pending} disabledReason={test.pending ? undefined : dirty ? '저장한 뒤 보낼 수 있습니다. 테스트 메일은 저장된 내용으로 보냅니다.' : undefined} onClick={() => void onTest()}>
                  테스트 메일 보내기
                </Button>
                <Button type="submit" busy={save.pending} disabledReason={save.pending ? undefined : !dirty ? '바뀐 내용이 없습니다.' : undefined}>
                  저장
                </Button>
              </div>
            </form>
          </Panel>
        </div>
      )}

      {edit && preview && <TemplatePreviewDialog onClose={() => setPreview(false)} templateKey={selected} draft={edit} />}
    </>
  )
}

/** 템플릿 미리보기: 변수를 예시 값으로 바꾼 제목 · 본문 (저장하지 않은 내용도 그대로) */
function TemplatePreviewDialog({ onClose, templateKey, draft }: { onClose: () => void; templateKey: MailTemplateKey; draft: Draft }) {
  const bad = unknownVariables(`${draft.subject}\n${draft.bodyMarkdown}`, templateKey)
  const vars = variablesFor(templateKey)
  // 그 템플릿에서 쓸 수 있는 변수만 바꾼다 (못 쓰는 변수는 그대로 보이게)
  const values = Object.fromEntries(vars.map((v) => [v.key, EXAMPLE_VALUES[v.key]]))
  return (
    <Dialog open onClose={onClose} size="lg" title={`${TEMPLATE_LABEL[templateKey]} 메일 미리보기`} description="변수를 예시 값으로 바꿔 보여 줍니다. 본문은 마크다운 원문 그대로입니다." footer={<Button onClick={onClose}>닫기</Button>}>
      <div className={s.mailBox} tabIndex={0} role="region" aria-label="메일 미리보기">
        <p className={s.mailTo}>받는 사람: {EXAMPLE_VALUES.email} (예시)</p>
        <p className={s.mailSubject}>{renderMail(draft.subject, values) || '(제목 없음)'}</p>
        <div className={s.mailBody}>{renderMail(draft.bodyMarkdown, values) || '(본문 없음)'}</div>
      </div>
      {bad.length > 0 && (
        <p className={s.warnLine}>
          <StatusBadge tone="warning">쓸 수 없는 변수</StatusBadge> {bad.join(' ')} 은 바뀌지 않고 그대로 보입니다. 저장할 때 고쳐 주세요.
        </p>
      )}
      <dl className={s.varList}>
        {vars.map((v) => (
          <div key={v.key}>
            <dt>{v.label}</dt>
            <dd>{values[v.key]}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  )
}
