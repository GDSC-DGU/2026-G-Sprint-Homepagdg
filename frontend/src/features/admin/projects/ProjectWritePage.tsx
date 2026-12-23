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
import { AdminImage, Button, ButtonLink, EmptyState, FileDrop, IconButton, PageHeader, RadioGroup, SwitchRow, TextArea, TextField, focusFirstInvalid, formatDate, formatDateTime, hasErrors, useToast } from '../ui'
import { IconChevron, IconGrip } from '../ui/icons'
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
 * 목록의 [프로젝트 등록하기]로 오면 등록, [수정]으로 오면(?id=) 저장된 값을 채운 수정 모드.
 * 넓은 화면은 왼쪽 입력칸 · 오른쪽 미리보기와 저장(따라 내려온다), 좁으면 한 줄로 잇는다.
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
        <PageHeader back={{ to: listPath, label: '프로젝트' }} title="프로젝트 수정" />
        <p className={s.state} role="status">
          프로젝트를 불러오는 중입니다.
        </p>
      </>
    )
  if (project.isError || !project.data)
    return (
      <>
        <PageHeader back={{ to: listPath, label: '프로젝트' }} title="프로젝트 수정" />
        <EmptyState
          title={isAdminRepoError(project.error) && project.error.code === 'NOT_FOUND' ? '프로젝트를 찾을 수 없습니다' : errorMessage(project.error)}
          description="이미 삭제되었을 수 있습니다. 목록에서 다시 선택해 주세요."
          action={
            <ButtonLink variant="secondary" to={listPath}>
              프로젝트 목록으로 가기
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
  const guard = useLeaveGuard(dirty, editing)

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
          ? `'${title}' 프로젝트를 수정했습니다.${draft.isPublic ? '' : ' 비공개 상태라 홈페이지에는 표시되지 않습니다.'}`
          : `'${title}' 프로젝트를 등록했습니다.${draft.isPublic ? '' : ' 비공개 상태입니다. 목록에서 공개로 바꿀 수 있습니다.'}`,
      )
      guard.allow()
      navigate(editing ? listPath : adminPath.projects)
    } catch (err) {
      if (isAdminRepoError(err) && err.fields) showErrors(linkErrorsOnScreen(draft, err.fields))
      else setFormError(errorMessage(err))
    }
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

  const problems = Object.values(errors).filter(Boolean).length
  const cohort = GENERATION_OPTIONS.find((o) => o.value === draft.cohort)?.label
  // 등록한 계정 · 시각, 수정한 계정 · 시각 (F-PRJ-003 5). 예전 기록을 옮겨 온 것은 원래 날짜만 있고, 날짜도 없으면 적지 않는다
  const meta =
    project &&
    [
      project.created.by.kind !== 'system' ? `등록 ${formatDateTime(project.created.at)} ${actorLabel(project.created.by)}` : !project.createdAtUnknown && `등록 ${formatDate(project.created.at)}`,
      project.updated && `마지막 수정 ${formatDateTime(project.updated.at)} ${actorLabel(project.updated.by)}`,
    ]
      .filter(Boolean)
      .join(', ')

  return (
    <>
      <PageHeader back={{ to: listPath, label: '프로젝트' }} title={editing ? '프로젝트 수정' : '프로젝트 등록'} meta={meta || undefined} />
      <form ref={formRef} className={s.form} noValidate onSubmit={submit} aria-label={editing ? '프로젝트 수정' : '프로젝트 등록'}>
        <div className={s.fields}>
          <section className={s.part} aria-labelledby="project-basic">
            <div>
              <h2 id="project-basic" className={s.partTitle}>
                기본 정보
              </h2>
              <p className={s.partDesc}>아카이브 목록에 표시됩니다.</p>
            </div>
            <FileDrop
              label="대표 이미지"
              pickLabel="이미지 선택하기"
              replaceLabel="이미지 바꾸기"
              rule={FILE_RULES.projectImage}
              value={draft.thumbnail && { url: draft.thumbnail.imageUrl, name: imageName(draft.thumbnail) }}
              busy={thumbUploading}
              onSelect={(f) => void uploadThumbnail(f)}
              onClear={() => update('thumbnail', null)}
              error={thumbError ?? errors.thumbnail}
              help="JPG, PNG 파일을 5MB까지 올릴 수 있습니다. 16:9 비율을 권장합니다."
            />
            <TextField label="프로젝트 이름" required value={draft.title} onChange={(e) => update('title', e.target.value)} error={errors.title} autoComplete="off" />
            <TextField
              label="한 줄 설명"
              required
              limit={PROJECT_SUMMARY_MAX}
              value={draft.summary}
              onChange={(e) => update('summary', e.target.value)}
              error={errors.summary}
              help="어떤 서비스인지 한 문장으로 소개해 주세요."
              autoComplete="off"
            />
            <RadioGroup legend="기수" name="cohort" look="chips" required options={GENERATION_OPTIONS} value={draft.cohort || null} onChange={(v) => update('cohort', v)} error={errors.cohort} />
          </section>

          <section className={s.part} aria-labelledby="project-detail">
            <div>
              <h2 id="project-detail" className={s.partTitle}>
                상세 정보
              </h2>
              <p className={s.partDesc}>프로젝트 상세 페이지에 표시됩니다. 입력하지 않은 항목은 표시되지 않습니다.</p>
            </div>
            <TextArea label="상세 설명" optional rows={7} value={draft.description} onChange={(e) => update('description', e.target.value)} help="어떤 문제를 어떻게 풀었는지 소개해 주세요." />
            <ImagesField
              images={draft.images}
              nameOf={imageName}
              uploading={imageUploading}
              error={imageError ?? errors.images}
              onUpload={(f) => void uploadImage(f)}
              onChange={(images) => update('images', images)}
            />
            <TextField
              label="팀원"
              optional
              value={draft.members}
              placeholder="김민준, 이서연"
              onChange={(e) => update('members', e.target.value)}
              help="공개에 동의한 사람만 입력해 주세요. 이름은 쉼표로 구분합니다."
              autoComplete="off"
            />
            <LinksField
              links={draft.links}
              errors={errors}
              onChange={(links, changed) => {
                setDraft((d) => ({ ...d, links }))
                // 고친 줄의 오류만 지우고, 줄을 더하거나 빼면 줄 번호가 바뀌니 링크 오류를 모두 지운다
                clearErrors((k) => (changed === undefined ? k.startsWith('links.') : k.startsWith(`links.${changed}.`)))
              }}
            />
          </section>
        </div>

        <div className={s.side}>
          <section aria-labelledby="project-preview">
            <h2 id="project-preview" className={s.sideTitle}>
              미리보기
            </h2>
            <div className={s.preview}>
              <span className={s.previewMedia}>{draft.thumbnail ? <AdminImage src={draft.thumbnail.imageUrl} alt="" /> : <span>대표 이미지</span>}</span>
              <p className={`${s.previewName} ${draft.title.trim() ? '' : s.blank}`}>{draft.title.trim() || '프로젝트 이름'}</p>
              <p className={s.previewSummary}>{draft.summary.trim() || '한 줄 설명'}</p>
              <p className={s.previewCohort}>{cohort ?? '기수'}</p>
            </div>
          </section>
          <SwitchRow label="홈페이지에 공개" description={draft.isPublic ? '저장하면 바로 공개됩니다.' : '운영진만 볼 수 있습니다.'} checked={draft.isPublic} onChange={(v) => update('isPublic', v)} />
          {(formError || problems > 0) && (
            <p className={s.formError} role="alert">
              {formError ?? `확인이 필요한 항목이 ${problems}개 있습니다.`}
            </p>
          )}
          <div className={s.formActions}>
            <Button type="submit" size="lg" block busy={save.pending} disabled={thumbUploading || !!imageUploading}>
              {editing ? '수정한 내용 저장하기' : '프로젝트 등록하기'}
            </Button>
            <ButtonLink variant="ghost" block to={listPath}>
              취소
            </ButtonLink>
          </div>
        </div>
      </form>
    </>
  )
}

/**
 * 추가 이미지 (최대 5장, 순서 = 상세 화면 순서, API-PRJ-006 imageIds).
 * 순서 바꾸기: 끌어 놓기 또는 줄의 위 · 아래 화살표 (키보드 · 화면 읽기).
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
  const headRef = useRef<HTMLSpanElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement | null>())
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [announce, setAnnounce] = useState('')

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
    setAnnounce(`${from + 1}번째 이미지를 ${to + 1}번째로 옮겼습니다.`)
    if (how === 'button' && dir) focusLater(`${moved.imageId}:${dir}`, `${moved.imageId}:${dir === 'up' ? 'down' : 'up'}`)
  }

  const remove = (index: number) => {
    const next = images.filter((_, i) => i !== index)
    onChange(next)
    setAnnounce(`${index + 1}번째 이미지를 삭제했습니다.`)
    const target = next[Math.min(index, next.length - 1)]
    focusLater(target ? `${target.imageId}:remove` : '')
  }

  const list = (images.length > 0 || uploading) && (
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
            if (dragging === null) return
            e.preventDefault()
            move(dragging, i, 'drag')
            setDragging(null)
            setOver(null)
          }}
          onDragEnd={() => {
            setDragging(null)
            setOver(null)
          }}
        >
          <IconGrip className={s.grip} />
          <span className={s.imageNo}>{i + 1}</span>
          <span className={s.imageThumb}>
            <AdminImage src={img.imageUrl} alt="" />
          </span>
          <span className={s.imageName}>{nameOf(img)}</span>
          <span className={s.imageActions}>
            <IconButton
              ref={(el) => {
                buttons.current.set(`${img.imageId}:up`, el)
              }}
              label={`${i + 1}번째 이미지 앞으로`}
              disabled={i === 0}
              onClick={() => move(i, i - 1, 'button', 'up')}
            >
              <IconChevron dir="up" />
            </IconButton>
            <IconButton
              ref={(el) => {
                buttons.current.set(`${img.imageId}:down`, el)
              }}
              label={`${i + 1}번째 이미지 뒤로`}
              disabled={i === images.length - 1}
              onClick={() => move(i, i + 1, 'button', 'down')}
            >
              <IconChevron dir="down" />
            </IconButton>
            <Button
              ref={(el) => {
                buttons.current.set(`${img.imageId}:remove`, el)
              }}
              variant="ghost"
              size="xs"
              aria-label={`${i + 1}번째 이미지 삭제`}
              onClick={() => remove(i)}
            >
              삭제
            </Button>
          </span>
        </li>
      ))}
      {uploading && (
        <li className={s.imageItem} role="status">
          <span className={s.imageName}>{uploading}</span>
          <span className={s.uploading}>올리는 중</span>
        </li>
      )}
    </ol>
  )

  return (
    <>
      <FileDrop
        label="추가 이미지"
        optional
        headRef={headRef}
        pickLabel="추가 이미지 선택하기"
        rule={FILE_RULES.projectImage}
        value={null}
        full={images.length + (uploading ? 1 : 0) >= PROJECT_IMAGE_MAX}
        busy={!!uploading}
        onSelect={onUpload}
        error={error}
        help={
          images.length
            ? `최대 ${PROJECT_IMAGE_MAX}장 중 ${images.length}장을 추가했습니다.${images.length > 1 ? ' 화살표로 순서를 바꿀 수 있습니다.' : ''}`
            : `JPG, PNG 파일을 최대 ${PROJECT_IMAGE_MAX}장, 장당 5MB까지 추가할 수 있습니다.`
        }
        before={list}
      />
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
    </>
  )
}

/**
 * 링크 (이름 + 주소 줄, API-PRJ-006 links). [링크 추가하기]로 줄을 더하고, 줄 [삭제]로 뺀다.
 * 이름 · 주소가 둘 다 빈 줄은 저장할 때 뺀다.
 */
function LinksField({ links, errors, onChange }: { links: ProjectLink[]; errors: Record<string, string>; onChange: (links: ProjectLink[], changed?: number) => void }) {
  const headRef = useRef<HTMLSpanElement>(null)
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
        <span ref={headRef} tabIndex={-1}>
          링크
        </span>
        <span className={s.optional}>(선택)</span>
      </legend>
      {links.length > 0 && (
        <ol className={s.linkList}>
          {/* 줄마다 이름표를 되풀이하지 않고 위에 한 번만. 화면 읽기는 칸마다 '링크 1 이름' 으로 읽는다 */}
          <li className={s.linkHead} aria-hidden="true">
            <span>이름</span>
            <span>주소</span>
          </li>
          {links.map((l, i) => (
            // 줄은 순서로만 구분된다 (이름 · 주소가 모두 바뀔 수 있음)
            <li key={i} className={s.linkRow}>
              <TextField
                ref={(el) => {
                  firstInputs.current[i] = el
                }}
                label={`링크 ${i + 1} 이름`}
                hideLabel
                value={l.label}
                placeholder="GitHub"
                onChange={(e) => set(i, { label: e.target.value })}
                error={errors[`links.${i}.label`]}
                autoComplete="off"
              />
              <TextField
                label={`링크 ${i + 1} 주소`}
                hideLabel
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
                variant="ghost"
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
        <Button variant="secondary" onClick={add}>
          링크 추가하기
        </Button>
      </div>
      <p className={s.linksHelp}>GitHub, 서비스, 데모 영상 링크를 추가할 수 있습니다.</p>
    </fieldset>
  )
}
