import { useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TEAMS_ERRORS, TEAMS_LEAVE, TEAMS_WRITE } from '@/content/teams'
import { useAuth, useHoldOnExpiry } from '@/features/auth/authContext'
import { Dialog } from '@/features/common/Dialog'
import { fieldAria } from '@/features/form/fieldAria'
import { Choices, ErrorText, Optional, Select } from '@/features/form/fields'
import f from '@/features/form/fields.module.css'
import { useLeaveGuard } from '@/features/form/useLeaveGuard'
import { fill } from '@/features/home/homeData'
import { useToday } from '@/hooks/useToday'
import { TeamsError, errorText } from './data/repository'
import { CONTENT_MAX, FILE_ACCEPT, FILE_MAX, HEADCOUNT_MAX, TITLE_MAX, countOf, fileError, reopenError, sizeLabel, toContactUrl, validatePost, type FieldErrors } from './data/rules'
import { useCreatePost, useTeamsMe, useTeamsRepo, useUpdatePost } from './data/teamsRepo'
import { TEAMS_CATEGORIES, TEAM_PARTS, type Attachment, type PostInput, type RecruitStatus, type TeamPartId, type TeamPost, type TeamsCategory } from './data/types'
import { Icon } from './parts'
import s from './teams.module.css'

interface FormState {
  category: TeamsCategory | ''
  title: string
  content: string
  files: Attachment[]
  startDate: string
  endDate: string
  parts: TeamPartId[]
  headcount: string
  contactUrl: string
  status: RecruitStatus
}

const emptyForm = (today: string): FormState => ({ category: '', title: '', content: '', files: [], startDate: today, endDate: '', parts: [], headcount: '', contactUrl: '', status: '모집중' })

const formOf = (p: TeamPost): FormState => ({
  category: p.category,
  title: p.title,
  content: p.content,
  files: p.attachments,
  startDate: p.startDate,
  endDate: p.endDate,
  parts: p.parts,
  headcount: p.headcount ? String(p.headcount) : '',
  contactUrl: p.contactUrl ?? '',
  status: p.status,
})

const toInput = (x: FormState): PostInput => ({
  category: x.category as TeamsCategory,
  title: x.title,
  startDate: x.startDate,
  endDate: x.endDate,
  parts: x.parts,
  headcount: x.headcount ? Number(x.headcount) : null,
  contactUrl: toContactUrl(x.contactUrl),
  content: x.content,
  attachmentIds: x.files.map((a) => a.id),
})

const STATUS_OPTIONS = [
  { value: '모집중', label: TEAMS_WRITE.statusOpen },
  { value: '마감', label: TEAMS_WRITE.statusClosed },
]

/**
 * 모집 글 양식: 글 내용(분류 · 제목 · 내용 · 첨부파일) → 모집 조건(기간 · 파트 · 인원 · 연락 링크, 수정이면 모집 상태도).
 * - 저장소가 받지 않는 칸(can.terms: 파트 · 인원 · 연락 링크)은 보이지 않는다
 * - 게시할 때 한꺼번에 검사하고, 틀린 첫 칸으로 간다. 고치면 그 칸의 오류가 바로 사라진다
 * - 저장하지 않는 화면이라, 쓰던 내용이 있으면 나가기 전에 묻는다 (사이트 안 이동은 팝업, 탭 닫기는 브라우저)
 * - 쓰는 중에 로그인 1시간이 끝나도 쓴 내용은 그대로 둔다 (F-AUTH-001 규칙 6). 새 탭에서 다시 로그인하면 이어서 저장할 수 있다
 */
export function PostForm({ post, back, onDone }: { post?: TeamPost; back: string; onDone: (p: { id: string }) => void }) {
  const today = useToday()
  const repo = useTeamsRepo()
  const me = useTeamsMe()
  const { user } = useAuth()
  const create = useCreatePost()
  const update = useUpdatePost()
  const formRef = useRef<HTMLFormElement>(null)
  const [initial] = useState<FormState>(() => (post ? formOf(post) : emptyForm(today)))
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failed, setFailed] = useState('')
  const [fileMsg, setFileMsg] = useState('')
  const [uploading, setUploading] = useState(0)
  const busy = create.isPending || update.isPending
  const saved = useRef(false)

  const initialJson = useMemo(() => JSON.stringify(initial), [initial])
  const dirty = JSON.stringify(form) !== initialJson
  const leave = useLeaveGuard(dirty && !busy, saved, { unload: true })
  useHoldOnExpiry(dirty)

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((x) => ({ ...x, [key]: value }))
    // 시작일과 모집 상태를 바꾸면 마감일 오류도 달라진다
    const also = key === 'startDate' || key === 'status' ? { endDate: undefined } : {}
    setErrors((e) => ({ ...e, [key]: undefined, ...also }))
    setFailed('')
  }
  const problems = Object.values(errors).filter(Boolean).length

  const goToFirstError = () =>
    requestAnimationFrame(() => {
      const el = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
      el?.closest('[data-field]')?.scrollIntoView({ block: 'center', behavior: 'instant' })
      el?.focus({ preventScroll: true })
    })

  const submit = () => {
    if (busy || uploading > 0) return
    setFailed('')
    const input = toInput(form)
    const found: FieldErrors = validatePost(input)
    if (!found.startDate && !found.endDate) {
      const err = post ? (form.status === '모집중' ? reopenError(form.endDate, today) : null) : form.endDate < today ? TEAMS_ERRORS.endPast : null
      if (err) found.endDate = err
    }
    setErrors(found)
    if (Object.values(found).some(Boolean)) return goToFirstError()
    const onSuccess = (p: { id: string }) => {
      saved.current = true
      onDone(p)
    }
    const onError = (e: unknown) => {
      if (e instanceof TeamsError && e.code === 'INVALID' && e.fields) {
        setErrors(e.fields)
        goToFirstError()
      } else setFailed(errorText(e, post ? TEAMS_ERRORS.saveFailed : TEAMS_ERRORS.publishFailed))
    }
    if (post) update.mutate({ id: post.id, input: { ...input, status: form.status } }, { onSuccess, onError })
    else create.mutate({ input }, { onSuccess, onError })
  }

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return
    setFileMsg('')
    const room = FILE_MAX - form.files.length - uploading
    const picked = Array.from(list)
    if (picked.length > room) setFileMsg(fill(TEAMS_ERRORS.files, { max: FILE_MAX }))
    for (const file of picked.slice(0, Math.max(0, room))) {
      const err = fileError(file)
      if (err) {
        setFileMsg(err)
        continue
      }
      setUploading((n) => n + 1)
      try {
        const a = await repo.upload(file, me)
        setForm((x) => (x.files.length < FILE_MAX ? { ...x, files: [...x.files, a] } : x))
      } catch (e) {
        setFileMsg(errorText(e, fill(TEAMS_ERRORS.fileFailed, { file: file.name })))
      } finally {
        setUploading((n) => n - 1)
      }
    }
  }

  const text = post ? TEAMS_LEAVE.edit : TEAMS_LEAVE.create
  return (
    <>
      <form
        ref={formRef}
        className={s.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <section aria-labelledby="form-content">
          <h2 id="form-content">{TEAMS_WRITE.content}</h2>
          <Field label={TEAMS_WRITE.category} group="category">
            <div className={s.five}>
              <Choices id="category" labelId="category-label" required value={form.category} error={errors.category} options={TEAMS_CATEGORIES.map((c) => ({ value: c, label: c }))} onChange={(c) => set('category', c as TeamsCategory)} />
            </div>
          </Field>
          <Field label={TEAMS_WRITE.name} id="title" error={errors.title} count={[countOf(form.title), TITLE_MAX]}>
            <input id="title" className={f.input} value={form.title} placeholder={TEAMS_WRITE.namePlaceholder} autoComplete="off" required {...fieldAria('title', errors.title, true)} onChange={(e) => set('title', e.target.value)} />
          </Field>
          <Field label={TEAMS_WRITE.body} id="content" error={errors.content} help={TEAMS_WRITE.bodyHelp} count={[countOf(form.content), CONTENT_MAX]}>
            <textarea id="content" rows={9} className={f.input} value={form.content} placeholder={TEAMS_WRITE.bodyPlaceholder} required {...fieldAria('content', errors.content, true)} onChange={(e) => set('content', e.target.value)} />
          </Field>
          <Field
            label={TEAMS_WRITE.files}
            optional
            group="files"
            error={fileMsg || errors.attachmentIds}
            help={
              <>
                {TEAMS_WRITE.filesHelp} <span className={s.mouse}>{TEAMS_WRITE.filesDrop}</span>
              </>
            }
          >
            <Files files={form.files} uploading={uploading > 0} onAdd={(list) => void addFiles(list)} onRemove={(id) => set('files', form.files.filter((x) => x.id !== id))} />
          </Field>
        </section>

        <section aria-labelledby="form-terms">
          <h2 id="form-terms">{TEAMS_WRITE.terms}</h2>
          <Field label={TEAMS_WRITE.period} group="period" help={TEAMS_WRITE.periodHelp}>
            <div className={s.period}>
              <DateField id="startDate" label={TEAMS_WRITE.start} value={form.startDate} error={errors.startDate} onChange={(v) => set('startDate', v)} />
              <DateField id="endDate" label={TEAMS_WRITE.end} value={form.endDate} error={errors.endDate} min={post ? form.startDate : form.startDate > today ? form.startDate : today} onChange={(v) => set('endDate', v)} />
            </div>
          </Field>
          {repo.can.terms && (
            <>
              <Field label={TEAMS_WRITE.parts} optional group="parts" help={TEAMS_WRITE.partsHelp}>
                <div className={s.two}>
                  <Choices
                    id="parts"
                    labelId="parts-label"
                    multi
                    required={false}
                    value={form.parts}
                    error={errors.parts}
                    options={TEAM_PARTS.map((p) => ({ value: p.id, label: p.short }))}
                    onChange={(id) => set('parts', TEAM_PARTS.map((p) => p.id).filter((x) => (x === id ? !form.parts.includes(x) : form.parts.includes(x))))}
                  />
                </div>
              </Field>
              <Field label={TEAMS_WRITE.people} optional id="headcount" error={errors.headcount}>
                <Select id="headcount" className={s.people} value={form.headcount} {...fieldAria('headcount', errors.headcount)} onChange={(e) => set('headcount', e.target.value)}>
                  <option value="">{TEAMS_WRITE.peopleAny}</option>
                  {Array.from({ length: HEADCOUNT_MAX }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {fill(TEAMS_WRITE.peopleN, { n })}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={TEAMS_WRITE.contact} optional id="contactUrl" error={errors.contactUrl} help={TEAMS_WRITE.contactHelp}>
                <input id="contactUrl" type="url" inputMode="url" autoComplete="off" className={f.input} value={form.contactUrl} placeholder={TEAMS_WRITE.contactPlaceholder} {...fieldAria('contactUrl', errors.contactUrl, true)} onChange={(e) => set('contactUrl', e.target.value)} />
              </Field>
            </>
          )}
          {post && (
            <Field label={TEAMS_WRITE.status} group="status" help={TEAMS_WRITE.statusHelp}>
              <div className={s.two} data-keep="">
                <Choices id="status" labelId="status-label" required value={form.status} error={errors.status} options={STATUS_OPTIONS} onChange={(v) => set('status', v as RecruitStatus)} />
              </div>
            </Field>
          )}
        </section>

        <div className={s.foot}>
          <p role="alert">{failed ? <ErrorText>{failed}</ErrorText> : problems > 0 && <ErrorText>{fill(TEAMS_WRITE.problems, { n: problems })}</ErrorText>}</p>
          <div>
            <Link className="btn-plain" to={back}>
              {TEAMS_WRITE.cancel}
            </Link>
            {!post && user && <p>{fill(TEAMS_WRITE.by, { name: user.name })}</p>}
            <button type="submit" className="btn-primary" aria-disabled={busy || uploading > 0 || undefined}>
              {busy ? (post ? TEAMS_WRITE.saving : TEAMS_WRITE.submitting) : post ? TEAMS_WRITE.save : TEAMS_WRITE.submit}
            </button>
          </div>
        </div>
      </form>

      <Dialog open={leave.asking} onClose={leave.stay} title={text.title} body={text.body}>
        <button type="button" className="btn-plain" data-autofocus="" onClick={leave.stay}>
          {text.stay}
        </button>
        <button type="button" className="btn-primary btn-danger" onClick={leave.go}>
          {TEAMS_LEAVE.ok}
        </button>
      </Dialog>
    </>
  )
}

/**
 * 이름표(칸 위) + 칸 + 오류와 도움말(왼쪽) · 글자 수(오른쪽).
 * id 는 칸 하나일 때(label), group 은 여러 칸을 묶을 때(이름표 id 가 '<group>-label').
 */
function Field({ label, id, group, optional = false, error, help, count, children }: { label: string; id?: string; group?: string; optional?: boolean; error?: string; help?: ReactNode; count?: readonly [number, number]; children: ReactNode }) {
  const name = (
    <>
      {label}
      {optional && (
        <>
          {' '}
          <Optional />
        </>
      )}
    </>
  )
  // 고르는 칸(Choices)은 제 이름표와 오류를 스스로 잇는다. 여기서는 파일 · 기간처럼 묶음 이름이 없는 것만 잇는다
  const bare = group === 'files' || group === 'period'
  const descId = id ? `${id}-desc` : `${group}-help`
  return (
    <div className={s.field} data-field="" {...(bare ? { role: 'group', 'aria-labelledby': `${group}-label`, 'aria-describedby': error || help ? descId : undefined } : {})}>
      {id ? (
        <label htmlFor={id} className={s.label}>
          {name}
        </label>
      ) : (
        <p id={`${group}-label`} className={s.label}>
          {name}
        </p>
      )}
      {children}
      {(error || help || count) && (
        <div className={s.under}>
          <div id={descId}>
            {error && <ErrorText>{error}</ErrorText>}
            {help && <span>{help}</span>}
          </div>
          {count && <span data-over={count[0] > count[1] || undefined}>{fill(TEAMS_WRITE.count, { n: count[0].toLocaleString(), max: count[1].toLocaleString() })}</span>}
        </div>
      )}
    </div>
  )
}

function DateField({ id, label, value, min, error, onChange }: { id: string; label: string; value: string; min?: string; error?: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="date" className={f.input} value={value} min={min} max="9999-12-31" required {...fieldAria(id, error)} onChange={(e) => onChange(e.target.value)} />
      {error && (
        <p id={`${id}-desc`}>
          <ErrorText>{error}</ErrorText>
        </p>
      )}
    </div>
  )
}

/** 첨부파일: 올린 파일 줄 + [파일 첨부하기]. 이 자리에 끌어다 놓아도 된다. 다 채우면 버튼이 사라진다 */
function Files({ files, uploading, onAdd, onRemove }: { files: readonly Attachment[]; uploading: boolean; onAdd: (list: FileList | null) => void; onRemove: (id: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const drag = (on: boolean) => (e: DragEvent) => {
    e.preventDefault()
    setOver(on)
  }
  return (
    <div
      className={s.drop}
      data-over={over || undefined}
      onDragOver={drag(true)}
      onDragLeave={drag(false)}
      onDrop={(e) => {
        drag(false)(e)
        onAdd(e.dataTransfer.files)
      }}
    >
      {files.length > 0 && (
        <ul className={s.fileList}>
          {files.map((x) => (
            <li key={x.id}>
              <Icon name="doc" size={22} />
              <b>{x.name}</b>
              <span>{sizeLabel(x.size)}</span>
              <button type="button" className="btn-plain" aria-label={`${x.name} ${TEAMS_WRITE.detach}`} onClick={() => onRemove(x.id)}>
                {TEAMS_WRITE.detach}
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.length < FILE_MAX && (
        <button type="button" className="btn-secondary" aria-disabled={uploading || undefined} onClick={() => !uploading && inputRef.current?.click()}>
          <Icon name="clip" />
          {uploading ? TEAMS_WRITE.attaching : TEAMS_WRITE.attach}
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={FILE_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          onAdd(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}
