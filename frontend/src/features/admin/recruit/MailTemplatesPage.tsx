import { useQuery } from '@tanstack/react-query'
import { useId, useRef, useState, type ReactNode } from 'react'
import { useAction } from '../boards/useAction'
import { useLeaveGuard } from '../boards/useLeaveGuard'
import { useNow } from '../dashboard/useNow'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { BODY_MAX, EXAMPLE_VALUES, MAIL_TEMPLATE_KEYS, SUBJECT_MAX, TEMPLATE_AUDIENCE, TEMPLATE_LABEL, insertAt, variablesFor, type MailTemplateKey, type ResultMailTemplate } from '../data/recruit/mail'
import { useAdminRepos } from '../data/useAdminData'
import { sampleOnly } from '../sample'
import { adminPath, screenById } from '../screens'
import { Button, ButtonLink, EmptyState, PageHeader, SaveBar, StatusBadge, TextArea, TextField, focusFirstInvalid, formatWhen, hasErrors, useConfirm, useToast } from '../ui'
import { mailErrors, missingInterview, previewLines, toStored, toView, toggleBold, type Line, type MailDraft, type Piece } from './mailText'
import s from './setup.module.css'

const screen = screenById('P-ARC-06')

const viewOf = (t: ResultMailTemplate): MailDraft => ({ subject: toView(t.subject), body: toView(t.bodyMarkdown) })
const same = (a: MailDraft, b: MailDraft) => a.subject === b.subject && a.body === b.body

/**
 * 메일 문구 (P-ARC-06, F-RCT-009, API-RCT-022 · 023 · 034). 왼쪽 메일 4종(추가 · 삭제 없음) | 제목과 본문 | 미리보기.
 * 변수는 '{이름}' 처럼 보이고 저장할 때 API 모양({{name}})으로 바꾼다 (mailText.ts). 메일마다 쓰던 내용은 다른 메일을 보고 와도 남는다.
 * 테스트 메일은 로그인한 운영진에게 예시 값을 채워 보낸다. 저장된 문구로 보내므로 고친 것이 있으면 먼저 저장한다.
 */
export function MailTemplatesPage() {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const now = useNow()
  const list = useQuery({ queryKey: adminKeys.section('recruit', 'mailTemplates'), queryFn: () => repos.recruit.listMailTemplates() })
  const templates = list.data?.templates ?? []

  const [selected, setSelected] = useState<MailTemplateKey>('DOC_PASS')
  const [drafts, setDrafts] = useState<Partial<Record<MailTemplateKey, MailDraft>>>({})
  const [errors, setErrors] = useState<Partial<MailDraft>>({})
  /** 마지막으로 쓰던 칸: 자동 입력 항목이 들어갈 자리 */
  const [field, setField] = useState<keyof MailDraft>('body')
  const formRef = useRef<HTMLFormElement>(null)
  const subjectRef = useRef<HTMLInputElement>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const headRef = useRef<HTMLHeadingElement>(null)
  const varsId = useId()

  const isDirty = (t: ResultMailTemplate) => !!drafts[t.key] && !same(drafts[t.key]!, viewOf(t))
  useLeaveGuard(templates.some(isDirty), true)
  const save = useAction(async (key: MailTemplateKey, d: MailDraft) => {
    await repos.recruit.saveMailTemplate(key, { subject: toStored(d.subject), bodyMarkdown: toStored(d.body) })
    // 새 문구를 받은 뒤에 쓰던 내용을 버린다 (못 받았으면 화면에 남긴다)
    if (!(await list.refetch({ cancelRefetch: false })).isError) setDrafts((all) => ({ ...all, [key]: undefined }))
  })
  const test = useAction((key: MailTemplateKey) => repos.recruit.sendMailTemplateTest(key))

  const header = (more?: ReactNode) => (
    <PageHeader
      title={screen.title}
      description={screen.summary}
      actions={
        <>
          <ButtonLink variant="secondary" to={adminPath.applicants}>
            지원자 보기
          </ButtonLink>
          {more}
        </>
      }
    />
  )
  const current = templates.find((t) => t.key === selected)
  if (!current)
    return (
      <>
        {header()}
        {list.isError ? (
          <EmptyState title="메일 문구를 불러오지 못했습니다" description={errorMessage(list.error)} action={<Button onClick={() => void list.refetch()}>다시 불러오기</Button>} />
        ) : (
          <p className={s.loading} role="status">
            불러오는 중입니다
          </p>
        )}
      </>
    )

  const draft = drafts[selected] ?? viewOf(current)
  const dirty = isDirty(current)
  const name = `${TEMPLATE_LABEL[selected]} 메일`
  const vars = variablesFor(selected)
  const set = (next: Partial<MailDraft>) => {
    setDrafts((d) => ({ ...d, [selected]: { ...draft, ...next } }))
    setErrors({})
  }
  /** 칸의 글을 바꾸고 커서를 그 자리에 둔다 */
  const write = (key: keyof MailDraft, text: string, start: number, end = start) => {
    set({ [key]: text })
    const el = key === 'subject' ? subjectRef.current : bodyRef.current
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start, end)
    })
  }
  const insert = (label: string) => {
    const el = field === 'subject' ? subjectRef.current : bodyRef.current
    const at = el?.selectionStart ?? draft[field].length
    const r = insertAt(draft[field], `{${label}}`, at, el?.selectionEnd ?? at)
    write(field, r.text, r.caret)
  }
  const bold = () => {
    const el = bodyRef.current
    if (!el || el.selectionStart === el.selectionEnd) return toast.info('굵게 표시할 글을 먼저 선택해 주세요.')
    const r = toggleBold(draft.body, el.selectionStart, el.selectionEnd)
    write('body', r.text, r.start, r.end)
  }

  /** 저장해도 되는지: 칸 검사 → 서류 합격 메일에 면접 안내가 빠졌으면 한 번 묻는다 */
  const check = async () => {
    const found = mailErrors(selected, draft)
    setErrors(found)
    if (hasErrors(found)) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current))
      return false
    }
    const lost = missingInterview(selected, draft.body)
    if (!dirty || lost.length === 0) return true
    return confirm({
      title: '면접 안내 없이 저장할까요?',
      body: `${lost.length === 2 ? '면접 일시와 장소' : lost[0]}가 빠져 있습니다. 합격자에게 면접 일정을 알릴 수 없습니다.`,
      confirmLabel: '이대로 저장하기',
      cancelLabel: '계속 수정하기',
    })
  }
  const fail = (e: unknown) => {
    if (isAdminRepoError(e) && e.fields) setErrors({ subject: e.fields.subject, body: e.fields.bodyMarkdown })
    toast.error(errorMessage(e))
  }

  const onSave = async () => {
    if (!(await check())) return
    try {
      await save.run(selected, draft)
      toast.success(`${name}을 저장했습니다. 다음 발송부터 적용됩니다.`)
      headRef.current?.focus({ preventScroll: true })
    } catch (e) {
      fail(e)
    }
  }
  const onTest = async () => {
    if (!(await check())) return
    const ok = await confirm({
      title: '테스트 메일을 보낼까요?',
      body: `${name}을 로그인한 운영진의 이메일로 보냅니다. 지원자에게는 보내지 않습니다.${dirty ? ' 수정한 내용도 함께 저장됩니다.' : ''}`,
      confirmLabel: dirty ? '저장하고 보내기' : '테스트 메일 보내기',
    })
    if (!ok) return
    try {
      if (dirty) await save.run(selected, draft)
      const r = await test.run(selected)
      toast.success(`${r.sentTo} 주소로 테스트 메일을 보냈습니다.${sampleOnly(' 예시 화면이라 실제로 보내지는 않습니다.')}`)
    } catch (e) {
      fail(e)
    }
  }

  const busy = save.pending || test.pending
  return (
    <>
      {header(
        <Button variant="secondary" busy={test.pending} disabled={busy} onClick={() => void onTest()}>
          테스트 메일 보내기
        </Button>,
      )}
      <div className={s.savedLine}>
        <StatusBadge tone={dirty ? 'warning' : 'muted'}>{dirty ? '저장 전' : '저장 완료'}</StatusBadge>
        <span className={s.soft}>
          {dirty && '마지막 저장 '}
          {formatWhen(current.updatedAt, now)}
        </span>
      </div>
      <div className={s.mail}>
        <nav aria-label="메일 종류">
          <ul className={s.mailList}>
            {MAIL_TEMPLATE_KEYS.map((key) => {
              const t = templates.find((x) => x.key === key)
              return (
                t && (
                  <li key={key}>
                    <button
                      type="button"
                      aria-current={key === selected ? 'true' : undefined}
                      onClick={() => {
                        setSelected(key)
                        setErrors({})
                        setField('body')
                      }}
                    >
                      <span className={s.mailName}>
                        {TEMPLATE_LABEL[key]}
                        {isDirty(t) && <span className={s.mailDirty}>저장 전</span>}
                      </span>
                      <span className={s.mailTo}>{TEMPLATE_AUDIENCE[key]}</span>
                    </button>
                  </li>
                )
              )
            })}
          </ul>
        </nav>

        <section aria-labelledby={`${varsId}-title`}>
          <h2 id={`${varsId}-title`} ref={headRef} tabIndex={-1} className={`visually-hidden ${s.quiet}`}>
            {name} 수정
          </h2>
          <form
            ref={formRef}
            className={s.mailForm}
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              if (dirty) void onSave()
            }}
          >
            <TextField ref={subjectRef} label="메일 제목" required limit={SUBJECT_MAX} value={draft.subject} error={errors.subject} onFocus={() => setField('subject')} onChange={(e) => set({ subject: e.target.value })} />
            <div role="group" aria-labelledby={varsId}>
              <p id={varsId} className={s.label}>
                자동 입력 항목 <span className={s.labelNote}>누르면 커서 위치에 입력됩니다</span>
              </p>
              <div className={s.vars}>
                {vars.map((v) => (
                  // 누르는 동안 입력칸의 커서가 사라지지 않게
                  <Button key={v.key} variant="secondary" size="xs" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(v.label)}>
                    {v.label}
                  </Button>
                ))}
              </div>
            </div>
            <div className={s.mailBody}>
              <Button variant="secondary" size="xs" onMouseDown={(e) => e.preventDefault()} onClick={bold}>
                굵게
              </Button>
              <TextArea
                ref={bodyRef}
                label="본문"
                required
                rows={16}
                limit={BODY_MAX}
                value={draft.body}
                error={errors.body}
                help={selected === 'FINAL_PASS' ? '초대 링크는 회원 초대 메일로 따로 보냅니다. 초대 메일을 확인하라는 안내를 남겨 주세요.' : '별표 두 개로 감싼 글은 메일에서 굵게 표시됩니다.'}
                onFocus={() => setField('body')}
                onChange={(e) => set({ body: e.target.value })}
              />
            </div>
          </form>
        </section>

        <MailPreview templateKey={selected} draft={draft} />
      </div>
      {dirty && (
        <SaveBar>
          <Button busy={save.pending} disabled={busy} onClick={() => void onSave()}>
            {name} 저장하기
          </Button>
        </SaveBar>
      )}
    </>
  )
}

const Pieces = ({ pieces }: { pieces: readonly Piece[] }) =>
  pieces.map((p, i) => {
    const text = p.mark ? <mark data-mark={p.mark}>{p.text}</mark> : p.text
    return p.bold ? <b key={i}>{text}</b> : <span key={i}>{text}</span>
  })

/** 받는 사람이 볼 메일: 예시 값을 넣고, 굵게와 목록을 바꿔 보여 준다 */
function MailPreview({ templateKey, draft }: { templateKey: MailTemplateKey; draft: MailDraft }) {
  const values = Object.fromEntries(variablesFor(templateKey).map((v) => [v.label, EXAMPLE_VALUES[v.key]]))
  const lines = previewLines(draft.body, values)
  // 이어진 목록 줄은 한 묶음으로
  const blocks: (Line | Line[])[] = []
  for (const line of lines) {
    const last = blocks.at(-1)
    if (!line.item) blocks.push(line)
    else if (Array.isArray(last)) last.push(line)
    else blocks.push([line])
  }
  return (
    <section className={s.mailPreview} aria-labelledby="mail-preview">
      <h2 id="mail-preview" className={s.label}>
        미리보기
      </h2>
      <div className={s.mailBox}>
        <div className={s.mailHead}>
          <p>
            <b>
              <Pieces pieces={previewLines(draft.subject, values)[0].pieces} />
            </b>
          </p>
          <p className={s.mailTo}>받는 사람 {EXAMPLE_VALUES.email}</p>
        </div>
        <div className={s.mailText}>
          {blocks.map((b, i) =>
            Array.isArray(b) ? (
              <ul key={i}>
                {b.map((line, j) => (
                  <li key={j}>
                    <Pieces pieces={line.pieces} />
                  </li>
                ))}
              </ul>
            ) : (
              <p key={i}>
                <Pieces pieces={b.pieces} />
              </p>
            ),
          )}
        </div>
      </div>
      <p className={s.note}>회색 부분은 예시이며, 발송할 때 지원자 정보로 바뀝니다.</p>
    </section>
  )
}
