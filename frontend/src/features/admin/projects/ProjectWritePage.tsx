import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAction } from '../boards/useAction'
import { useLeaveGuard } from '../boards/useLeaveGuard'
import { actorLabel } from '../data/common/accounts'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { FILE_RULES } from '../data/common/fileRules'
import type { AdminProject, ProjectImage, ProjectLink } from '../data/projects/types'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath } from '../screens'
import { AdminImage, Button, ButtonLink, Checkbox, EmptyState, FileDrop, PageHeader, SelectField, TextArea, TextField, focusFirstInvalid, formatDate, formatDateTime, hasErrors, useConfirm, useToast } from '../ui'
import { IconErrorMark } from '../ui/icons'
import type { ProjectListReturn } from './ProjectListPage'
import {
  GENERATION_OPTIONS,
  PROJECT_IMAGE_MAX,
  PROJECT_SUMMARY_MAX,
  draftChanged,
  draftFromProject,
  emptyProjectDraft,
  fileNameOf,
  linkErrorsOnScreen,
  moveItem,
  toProjectInput,
  validateProjectDraft,
  type ProjectDraft,
} from './projectForm'
import s from './projects.module.css'

/** 목록으로 돌아갈 주소 (목록에서 왔으면 그때의 검색어 · 거르기 · 쪽 그대로) */
function useListPath() {
  const state = useLocation().state as Partial<ProjectListReturn> | null
  return `${adminPath.projects}${state?.listSearch ?? ''}`
}

/**
 * P-APJ-02 프로젝트 등록 · 수정 (F-PRJ-003, API-PRJ-004~007).
 * 목록의 [프로젝트 등록]으로 오면 등록, [수정]으로 오면(?id=) 저장된 값을 채운 수정 모드.
 */
export function ProjectWritePage() {
  const [params] = useSearchParams()
  const id = params.get('id')
  return id ? <EditProject id={id} /> : <ProjectForm key="new" />
}

function EditProject({ id }: { id: string }) {
  const repos = useAdminRepos()
  const listPath = useListPath()
  const project = useQuery({ queryKey: adminKeys.section('projects', 'detail', id), queryFn: () => repos.projects.get(id), staleTime: Infinity })

  if (project.isPending)
    return (
      <>
        <PageHeader back={{ to: listPath, label: '프로젝트 관리' }} title="프로젝트 수정" />
        <p className={s.state} role="status">
          프로젝트를 불러오는 중입니다
        </p>
      </>
    )
  if (project.isError || !project.data)
    return (
      <>
        <PageHeader back={{ to: listPath, label: '프로젝트 관리' }} title="프로젝트 수정" />
        <EmptyState
          title={isAdminRepoError(project.error) && project.error.code === 'NOT_FOUND' ? '프로젝트를 찾을 수 없습니다.' : errorMessage(project.error)}
          description="이미 삭제되었거나 주소가 바뀌었을 수 있습니다. 목록에서 다시 골라 주세요."
          action={
            <ButtonLink variant="secondary" to={listPath}>
              프로젝트 목록으로
            </ButtonLink>
          }
        />
      </>
    )
  // 저장된 값으로 한 번만 채운다 (뒤에서 다시 불러와도 쓰던 칸을 덮지 않게: staleTime Infinity + key)
  return <ProjectForm key={id} project={project.data} />
}

function ProjectForm({ project }: { project?: AdminProject }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const listPath = useListPath()
  const formRef = useRef<HTMLFormElement>(null)
  const editing = !!project

  const [initial] = useState<ProjectDraft>(() => (project ? draftFromProject(project) : emptyProjectDraft()))
  const [draft, setDraft] = useState<ProjectDraft>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  /** 이번에 올린 이미지의 원래 파일 이름 (미리보기 주소에는 이름이 없어서) */
  const [names, setNames] = useState<Record<string, string>>({})
  const [thumbUploading, setThumbUploading] = useState(false)
  const [thumbError, setThumbError] = useState<string | null>(null)
  const [imageUploading, setImageUploading] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const dirty = draftChanged(draft, initial)
  const guard = useLeaveGuard(dirty)

  const clearErrors = (match: (key: string) => boolean) =>
    setErrors((e) => {
      const keys = Object.keys(e).filter(match)
      if (!keys.length) return e
      const next = { ...e }
      for (const k of keys) delete next[k]
      return next
    })
  const update = <K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    clearErrors((k) => k === key)
  }

  const save = useAction((d: ProjectDraft) => (project ? repos.projects.update(project.id, toProjectInput(d)) : repos.projects.create(toProjectInput(d))))

  const showErrors = (found: Record<string, string>) => {
    setErrors(found)
    requestAnimationFrame(() => focusFirstInvalid(formRef.current))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const found = validateProjectDraft(draft)
    if (hasErrors(found)) return showErrors(found)
    setErrors({})
    try {
      await save.run(draft)
      const title = draft.title.trim()
      toast.success(
        editing
          ? `‘${title}’ 프로젝트를 저장했습니다.${draft.isPublic ? '' : ' 비공개라 Projects 페이지에는 보이지 않습니다.'}`
          : `‘${title}’ 프로젝트를 등록했습니다.${draft.isPublic ? '' : ' 비공개로 등록했습니다. 공개하려면 목록에서 공개를 켜 주세요.'}`,
      )
      guard.allow()
      navigate(editing ? listPath : adminPath.projects)
    } catch (err) {
      if (isAdminRepoError(err) && err.fields) showErrors(linkErrorsOnScreen(draft, err.fields))
      else setFormError(errorMessage(err))
    }
  }

  const cancel = async () => {
    if (dirty && !(await confirm({ title: editing ? '수정을 그만둘까요?' : '등록을 그만둘까요?', body: '저장하지 않은 내용이 사라집니다.', confirmLabel: '나가기', tone: 'danger' }))) return
    guard.allow()
    navigate(listPath)
  }

  const remember = (img: ProjectImage, file: File) => setNames((n) => ({ ...n, [img.imageId]: file.name }))
  const imageName = (img: ProjectImage) => names[img.imageId] ?? fileNameOf(img.imageUrl)

  const uploadThumbnail = async (file: File) => {
    setThumbError(null)
    setThumbUploading(true)
    try {
      const img = await repos.projects.uploadImage(file)
      remember(img, file)
      update('thumbnail', img)
    } catch (err) {
      setThumbError(errorMessage(err))
    } finally {
      setThumbUploading(false)
    }
  }

  const uploadImage = async (file: File) => {
    setImageError(null)
    setImageUploading(file.name)
    try {
      const img = await repos.projects.uploadImage(file)
      remember(img, file)
      setDraft((d) => ({ ...d, images: [...d.images, img].slice(0, PROJECT_IMAGE_MAX) }))
      clearErrors((k) => k === 'images')
    } catch (err) {
      setImageError(errorMessage(err))
    } finally {
      setImageUploading(null)
    }
  }

  const longSummary = editing && initial.summary.length > PROJECT_SUMMARY_MAX
  // 등록한 계정 · 시각, 수정한 계정 · 시각 (F-PRJ-003 5)
  const meta = project ? (
    <>
      {project.created.by.kind === 'system' ? (
        // 예전 기록을 옮겨 온 프로젝트: 시각은 원래 기록의 날짜(첫 커밋)뿐이라 날짜만, 없으면 '-'
        <span>
          기존 기록 이전 · <span className="num">{project.createdAtUnknown ? '-' : formatDate(project.created.at)}</span>
        </span>
      ) : (
        <span>
          등록 {actorLabel(project.created.by)} · <span className="num">{formatDateTime(project.created.at)}</span>
        </span>
      )}
      {project.updated && (
        <span className={s.metaPart}>
          마지막 수정 {actorLabel(project.updated.by)} · <span className="num">{formatDateTime(project.updated.at)}</span>
        </span>
      )}
    </>
  ) : undefined

  return (
    <>
      <PageHeader
        back={{ to: listPath, label: '프로젝트 관리' }}
        title={editing ? '프로젝트 수정' : '프로젝트 등록'}
        description={editing ? '내용을 고쳐 [저장]하면 바로 반영됩니다. 공개를 끄면 Projects 페이지에서 바로 숨깁니다.' : '처음에는 비공개로 등록됩니다. 다 채운 뒤 공개하면 Projects 페이지에 표시됩니다.'}
        meta={meta}
      />
      <form ref={formRef} className={s.form} noValidate onSubmit={submit} aria-label={editing ? '프로젝트 수정' : '프로젝트 등록'}>
        {formError && (
          <p className={s.formError} role="alert">
            <IconErrorMark />
            {formError}
          </p>
        )}
        <section className={s.card} aria-labelledby="project-basic">
          <div className={s.cardHead}>
            <h2 id="project-basic" className={s.cardTitle}>
              기본 정보
            </h2>
            <p className={s.cardDesc}>썸네일 · 제목 · 간단한 설명 · 기수는 꼭 입력합니다. 목록 카드에 보이는 내용입니다.</p>
          </div>
          <div className={s.drop}>
            <FileDrop
              label="썸네일"
              required
              rule={FILE_RULES.projectImage}
              value={draft.thumbnail && { url: draft.thumbnail.imageUrl, name: imageName(draft.thumbnail) }}
              busy={thumbUploading}
              onSelect={(f) => void uploadThumbnail(f)}
              onClear={() => update('thumbnail', null)}
              error={thumbError ?? errors.thumbnail}
              help="JPG · PNG, 5MB 이하. 16:9 권장, 다른 비율은 카드에서 가운데를 기준으로 잘라 보입니다. 다시 고르면 바뀝니다."
            />
          </div>
          <TextField label="제목" required value={draft.title} onChange={(e) => update('title', e.target.value)} error={errors.title} autoComplete="off" />
          <TextField
            label="간단한 설명"
            required
            limit={PROJECT_SUMMARY_MAX}
            value={draft.summary}
            onChange={(e) => update('summary', e.target.value)}
            error={errors.summary}
            help={longSummary ? `저장소에서 옮겨 온 설명이라 ${PROJECT_SUMMARY_MAX}자를 넘습니다. 저장하려면 줄여 주세요.` : `프로젝트 카드에 보입니다. ${PROJECT_SUMMARY_MAX}자 이내.`}
          />
          <SelectField className={s.genField} label="기수" required placeholder="기수 선택" options={GENERATION_OPTIONS} value={draft.cohort} onChange={(e) => update('cohort', e.target.value)} error={errors.cohort} />
        </section>

        <section className={s.card} aria-labelledby="project-detail">
          <div className={s.cardHead}>
            <h2 id="project-detail" className={s.cardTitle}>
              상세 소개
            </h2>
            <p className={s.cardDesc}>프로젝트를 눌렀을 때 보이는 내용입니다. 모두 선택입니다.</p>
          </div>
          <TextArea label="상세 설명" rows={8} value={draft.description} onChange={(e) => update('description', e.target.value)} help="무엇을 만들었는지, 어떤 문제를 풀었는지 적습니다. 일반 텍스트로 보입니다." />
          <ImagesField
            images={draft.images}
            nameOf={imageName}
            uploading={imageUploading}
            error={imageError ?? errors.images}
            onUpload={(f) => void uploadImage(f)}
            onChange={(images) => update('images', images)}
          />
        </section>

        <section className={s.card} aria-labelledby="project-more">
          <div className={s.cardHead}>
            <h2 id="project-more" className={s.cardTitle}>
              팀원 · 링크 · 공개
            </h2>
            <p className={s.cardDesc}>팀원과 링크는 선택입니다. 링크 주소는 https:// 로 시작해야 합니다.</p>
          </div>
          <TextField label="팀원" value={draft.members} onChange={(e) => update('members', e.target.value)} help="팀원 이름을 쉼표로 구분해 적습니다." autoComplete="off" />
          <LinksField
            links={draft.links}
            errors={errors}
            onChange={(links, changed) => {
              setDraft((d) => ({ ...d, links }))
              // 고친 줄의 오류만 지우고, 줄을 더하거나 빼면 줄 번호가 바뀌니 링크 오류를 모두 지운다
              clearErrors((k) => (changed === undefined ? k.startsWith('links.') : k.startsWith(`links.${changed}.`)))
            }}
          />
          <Checkbox
            label="Projects 페이지에 공개"
            description={editing ? '끄면 Projects 페이지에서 바로 숨깁니다. 관리 목록에는 그대로 남습니다.' : '켜면 등록하자마자 Projects 페이지에 보입니다. 끄고 등록하면 관리 목록에만 남습니다.'}
            checked={draft.isPublic}
            onChange={(e) => update('isPublic', e.target.checked)}
          />
        </section>

        <div className={s.formActions}>
          <Button variant="secondary" onClick={() => void cancel()} disabled={save.pending}>
            취소
          </Button>
          <Button type="submit" busy={save.pending} disabled={thumbUploading || !!imageUploading}>
            {editing ? '저장' : '등록'}
          </Button>
        </div>
      </form>
    </>
  )
}

/**
 * 추가 이미지 (최대 5장, 순서 = 상세 화면 순서, API-PRJ-006 imageIds).
 * 순서 바꾸기: 끌어 놓기 또는 줄의 [앞으로] [뒤로] (키보드 · 화면 읽기).
 */
function ImagesField({
  images,
  nameOf,
  uploading,
  error,
  onUpload,
  onChange,
}: {
  images: ProjectImage[]
  nameOf: (img: ProjectImage) => string
  uploading: string | null
  error?: string | null
  onUpload: (file: File) => void
  onChange: (images: ProjectImage[]) => void
}) {
  const headRef = useRef<HTMLParagraphElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement | null>())
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [announce, setAnnounce] = useState('')
  const full = images.length >= PROJECT_IMAGE_MAX

  const focusLater = (key: string, fallback?: string) =>
    requestAnimationFrame(() => {
      const el = buttons.current.get(key)
      if (el && !el.disabled) el.focus()
      else if (fallback) buttons.current.get(fallback)?.focus()
      else headRef.current?.focus()
    })

  const move = (from: number, to: number, how: 'button' | 'drag', dir?: 'up' | 'down') => {
    if (from === to || to < 0 || to >= images.length) return
    const moved = images[from]
    onChange(moveItem(images, from, to))
    setAnnounce(`${from + 1}번째 이미지(${nameOf(moved)})를 ${to + 1}번째로 옮겼습니다.`)
    if (how === 'button' && dir) focusLater(`${moved.imageId}:${dir}`, `${moved.imageId}:${dir === 'up' ? 'down' : 'up'}`)
  }

  const remove = (index: number) => {
    const next = images.filter((_, i) => i !== index)
    onChange(next)
    setAnnounce(`${index + 1}번째 이미지(${nameOf(images[index])})를 뺐습니다.`)
    const target = next[Math.min(index, next.length - 1)]
    focusLater(target ? `${target.imageId}:remove` : '')
  }

  return (
    <div className={`${s.images} ${s.drop}`}>
      {full ? (
        <>
          <p ref={headRef} tabIndex={-1} className={s.imagesHead}>
            추가 이미지 <span className="num">{images.length}</span>/{PROJECT_IMAGE_MAX}
          </p>
          <p className={s.imagesLimit}>추가 이미지는 최대 {PROJECT_IMAGE_MAX}장까지 올릴 수 있습니다. 다른 이미지를 올리려면 목록에서 하나를 빼 주세요.</p>
        </>
      ) : (
        <>
          <p ref={headRef} tabIndex={-1} className="visually-hidden">
            추가 이미지 {images.length}장
          </p>
          <FileDrop
            label={`추가 이미지 (${images.length}/${PROJECT_IMAGE_MAX})`}
            rule={FILE_RULES.projectImage}
            value={null}
            preview="file"
            busy={!!uploading}
            onSelect={onUpload}
            error={error}
            help={`JPG · PNG, 장당 5MB 이하, 최대 ${PROJECT_IMAGE_MAX}장. 프로젝트 상세에 이 순서대로 보입니다. 끌어 놓거나 [앞으로] [뒤로]로 순서를 바꿉니다.`}
          />
        </>
      )}
      {full && error && (
        <p className={s.fieldError} role="alert">
          {error}
        </p>
      )}
      {(images.length > 0 || uploading) && (
        <ol className={s.imageList} aria-label="추가 이미지 순서">
          {images.map((img, i) => (
            <li
              key={img.imageId}
              className={`${s.imageItem} ${dragging === i ? s.dragging : ''} ${over === i && dragging !== null && dragging !== i ? s.dropTarget : ''}`}
              draggable
              onDragStart={(e) => {
                setDragging(i)
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', String(i))
              }}
              onDragOver={(e) => {
                if (dragging === null) return
                e.preventDefault()
                e.dataTransfer.dropEffect = 'move'
                setOver(i)
              }}
              onDragLeave={() => setOver((o) => (o === i ? null : o))}
              onDrop={(e) => {
                e.preventDefault()
                if (dragging !== null) move(dragging, i, 'drag')
                setDragging(null)
                setOver(null)
              }}
              onDragEnd={() => {
                setDragging(null)
                setOver(null)
              }}
            >
              <span className={s.grip} aria-hidden="true">
                ⋮⋮
              </span>
              <span className="num">{i + 1}</span>
              <span className={`${s.thumb} ${s.thumbSmall}`}>
                <AdminImage src={img.imageUrl} alt="" />
              </span>
              <span className={s.fileName}>{nameOf(img)}</span>
              <span className={s.imageActions}>
                <Button
                  ref={(el) => {
                    buttons.current.set(`${img.imageId}:up`, el)
                  }}
                  variant="ghost"
                  size="xs"
                  disabled={i === 0}
                  aria-label={`${i + 1}번째 이미지 앞으로`}
                  onClick={() => move(i, i - 1, 'button', 'up')}
                >
                  앞으로
                </Button>
                <Button
                  ref={(el) => {
                    buttons.current.set(`${img.imageId}:down`, el)
                  }}
                  variant="ghost"
                  size="xs"
                  disabled={i === images.length - 1}
                  aria-label={`${i + 1}번째 이미지 뒤로`}
                  onClick={() => move(i, i + 1, 'button', 'down')}
                >
                  뒤로
                </Button>
                <Button
                  ref={(el) => {
                    buttons.current.set(`${img.imageId}:remove`, el)
                  }}
                  variant="secondary"
                  size="xs"
                  aria-label={`${i + 1}번째 이미지 빼기`}
                  onClick={() => remove(i)}
                >
                  빼기
                </Button>
              </span>
            </li>
          ))}
          {uploading && (
            <li className={s.imageItem} role="status">
              <span className={s.fileName}>{uploading}</span>
              <span className={s.uploadingText}>올리는 중…</span>
            </li>
          )}
        </ol>
      )}
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
    </div>
  )
}

/**
 * 링크 (이름 + 주소 줄, API-PRJ-006 links). [링크 추가]로 줄을 더하고, 줄 [삭제]로 뺀다.
 * 이름 · 주소가 둘 다 빈 줄은 저장할 때 뺀다.
 */
function LinksField({ links, errors, onChange }: { links: ProjectLink[]; errors: Record<string, string>; onChange: (links: ProjectLink[], changed?: number) => void }) {
  const headRef = useRef<HTMLHeadingElement>(null)
  const firstInputs = useRef<(HTMLInputElement | null)[]>([])
  const removeButtons = useRef<(HTMLButtonElement | null)[]>([])

  const set = (index: number, patch: Partial<ProjectLink>) => onChange(links.map((l, i) => (i === index ? { ...l, ...patch } : l)), index)
  const add = () => {
    onChange([...links, { label: '', url: '' }])
    requestAnimationFrame(() => firstInputs.current[links.length]?.focus())
  }
  const remove = (index: number) => {
    const next = links.filter((_, i) => i !== index)
    onChange(next)
    requestAnimationFrame(() => {
      const target = removeButtons.current[Math.min(index, next.length - 1)]
      if (next.length && target) target.focus()
      else headRef.current?.focus()
    })
  }

  return (
    <fieldset className={s.links}>
      <legend className={s.linksLegend}>
        <span ref={headRef} tabIndex={-1} className={s.imagesHead}>
          링크
        </span>
      </legend>
      <p className={s.linksHelp}>GitHub · 서비스 · 데모 영상처럼 이름과 주소를 적습니다. 상세 화면에 이 순서대로 보입니다.</p>
      {links.length > 0 && (
        <ol className={s.linkList}>
          {links.map((l, i) => (
            // 줄은 순서로만 구분된다 (이름 · 주소가 모두 바뀔 수 있음)
            <li key={i} className={s.linkRow}>
              <TextField
                ref={(el) => {
                  firstInputs.current[i] = el
                }}
                label={
                  <>
                    <span className="visually-hidden">링크 {i + 1} </span>이름
                  </>
                }
                value={l.label}
                placeholder="GitHub"
                onChange={(e) => set(i, { label: e.target.value })}
                error={errors[`links.${i}.label`]}
                autoComplete="off"
              />
              <TextField
                label={
                  <>
                    <span className="visually-hidden">링크 {i + 1} </span>주소
                  </>
                }
                type="url"
                inputMode="url"
                placeholder="https://"
                value={l.url}
                onChange={(e) => set(i, { url: e.target.value })}
                error={errors[`links.${i}.url`]}
                autoComplete="off"
              />
              <Button
                ref={(el) => {
                  removeButtons.current[i] = el
                }}
                className={s.linkRemove}
                variant="secondary"
                size="xs"
                aria-label={`링크 ${i + 1} 삭제`}
                onClick={() => remove(i)}
              >
                삭제
              </Button>
            </li>
          ))}
        </ol>
      )}
      <div>
        <Button variant="secondary" size="xs" onClick={add}>
          링크 추가
        </Button>
      </div>
    </fieldset>
  )
}
