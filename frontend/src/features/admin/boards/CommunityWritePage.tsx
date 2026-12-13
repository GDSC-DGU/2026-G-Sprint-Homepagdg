import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAdminMe } from '../auth/authContext'
import { ATTACHMENT_MAX, CONTENT_MAX_BYTES, TITLE_MAX_BYTES, type AdminPostDetail, type CommunityCategory } from '../data/boards/types'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { FILE_RULES, fileSizeLabel } from '../data/common/fileRules'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_SAMPLE, sampleOnly } from '../sample'
import { adminPath, screenById } from '../screens'
import { Button, ButtonLink, DateTimeField, EmptyState, FileDrop, PageHeader, RadioGroup, TextArea, TextField, focusFirstInvalid, hasErrors, useConfirm, useToast } from '../ui'
import { IconErrorMark, IconFile } from '../ui/icons'
import { useAction } from './useAction'
import { boardCategories } from './display'
import { LEAVE_CONFIRM, useLeaveGuard } from './useLeaveGuard'
import { categoryHelp, draftOf, emptyDraft, isDirty, needsPeriod, toCommunityInput, validateDraft, type CommunityDraft } from './writeForm'
import s from './boards.module.css'

/**
 * P-ABD-03 Community 게시글 작성 · 수정 (관리자, F-BRD-010).
 * - 공지 / 세션 / 행사 (예시 화면에서는 정보 공유 / 기타도), 회원 인증 없이 '운영진' 이름으로 게시
 * - 세션 · 행사는 기간 필수 (홈 캘린더 · 대시보드 행사 일정), 공지는 목록 위 고정
 * - 첨부: PDF · JPG · PNG, 파일당 10MB, 최대 2개(API-BRD-015), 이미지도 파일 이름으로만 (업로드는 흉내: 이 브라우저 안에서만)
 * - [취소] · 사이드바 이동 · 뒤로 가기는 쓴 내용이 있으면 '작성 중인 내용이 사라집니다.' 확인 후 (useLeaveGuard)
 * - 게시하면 Community 게시판 관리로 돌아가 새 글을 강조한다
 * - 수정 (F-BRD-010 2 · 3, API-BRD-016 · 017): 게시판 관리의 [수정](?id=)으로 열면 저장된 값을 채운다. 분류 · 제목 · 기간 · 내용 · 첨부를 고치고,
 *   저장하면 바로 반영되며 '수정됨'. 수정한 계정 · 시각은 내부 기록으로 남는다. 운영진 글만 (회원 글은 지우기만)
 */
export function CommunityWritePage() {
  const [params] = useSearchParams()
  const id = params.get('id')
  return id ? <EditPost id={id} /> : <PostForm key="new" />
}

function EditPost({ id }: { id: string }) {
  const repos = useAdminRepos()
  // 저장된 값으로 한 번만 채운다 (뒤에서 다시 불러와도 쓰던 칸을 덮지 않게: staleTime Infinity + key)
  const post = useQuery({ queryKey: adminKeys.section('boards', 'detail', id), queryFn: () => repos.boards.getPost(id), staleTime: Infinity, retry: false })
  const head = <PageHeader back={{ to: adminPath.community, label: 'Community 게시판 관리' }} title="Community 게시글 수정" />
  if (post.isPending)
    return (
      <>
        {head}
        <p className={s.state} role="status">
          게시글을 불러오는 중입니다
        </p>
      </>
    )
  if (post.isError || !post.data)
    return (
      <>
        {head}
        <EmptyState
          title={errorMessage(post.error)}
          description="이미 삭제되었거나 운영진이 쓴 글이 아닐 수 있습니다. 목록에서 다시 골라 주세요."
          action={
            <ButtonLink variant="secondary" to={adminPath.community}>
              Community 게시판 관리로
            </ButtonLink>
          }
        />
      </>
    )
  return <PostForm key={id} post={post.data} />
}

function PostForm({ post }: { post?: AdminPostDetail }) {
  const repos = useAdminRepos()
  const me = useAdminMe()
  const toast = useToast()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const screen = screenById('P-ABD-03')
  const formRef = useRef<HTMLFormElement>(null)
  const removeRefs = useRef<(HTMLButtonElement | null)[]>([])
  const attachHeadRef = useRef<HTMLParagraphElement>(null)

  const [initial] = useState<CommunityDraft>(() => (post ? draftOf(post) : emptyDraft()))
  const [draft, setDraft] = useState<CommunityDraft>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const dirty = isDirty(draft, initial)
  const guard = useLeaveGuard(dirty)

  const update = <K extends keyof CommunityDraft>(key: K, value: CommunityDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    // 고친 칸의 오류는 지운다 (기간은 두 칸이 서로 걸려 있어 함께)
    setErrors((e) => {
      if (!(key in e) && !(key === 'startDate' && e.endDate)) return e
      const next = { ...e }
      delete next[key]
      if (key === 'startDate') delete next.endDate
      return next
    })
  }

  const save = useAction(() => (post ? repos.boards.updatePost(post.id, toCommunityInput(draft)) : repos.boards.createPost(toCommunityInput(draft))))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    const found = validateDraft(draft)
    setErrors(found)
    if (hasErrors(found)) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current))
      return
    }
    try {
      const { postId } = await save.run()
      if (post) toast.success("게시글을 수정했습니다. 홈페이지에 바로 반영되고 '수정됨'이 표시됩니다.")
      else toast.success(ADMIN_SAMPLE ? `게시글을 게시했습니다. Community 목록에 '운영진' 이름으로 보입니다.` : `게시글을 게시했습니다. 작성자는 '운영진'으로 보입니다.`)
      guard.allow()
      navigate(`${adminPath.community}?post=${encodeURIComponent(postId)}`)
    } catch (err) {
      if (isAdminRepoError(err) && err.fields) {
        setErrors(err.fields)
        requestAnimationFrame(() => focusFirstInvalid(formRef.current))
      } else setFormError(errorMessage(err))
    }
  }

  const cancel = async () => {
    if (dirty && !(await confirm(LEAVE_CONFIRM))) return
    guard.allow()
    navigate(adminPath.community)
  }

  const upload = async (file: File) => {
    setUploadError(null)
    setUploading(file.name)
    try {
      const ref = await repos.uploads.upload(file, 'postAttachment')
      setDraft((d) => ({ ...d, attachments: [...d.attachments, ref].slice(0, ATTACHMENT_MAX) }))
      setErrors((x) => {
        const next = { ...x }
        delete next.attachments
        return next
      })
    } catch (err) {
      setUploadError(errorMessage(err))
    } finally {
      setUploading(null)
    }
  }

  const removeAttachment = (index: number) => {
    const next = draft.attachments.filter((_, i) => i !== index)
    setDraft((d) => ({ ...d, attachments: next }))
    // 다음(없으면 앞) 첨부의 [삭제]로, 하나도 없으면 첨부 제목으로 초점
    requestAnimationFrame(() => {
      const target = removeRefs.current[Math.min(index, next.length - 1)]
      if (next.length && target) target.focus()
      else attachHeadRef.current?.focus()
    })
  }

  const full = draft.attachments.length >= ATTACHMENT_MAX

  return (
    <>
      <PageHeader
        back={{ to: adminPath.community, label: 'Community 게시판 관리' }}
        title={post ? 'Community 게시글 수정' : screen.title}
        description={
          post
            ? "저장하면 홈페이지에 바로 반영되고 '수정됨'이 표시됩니다. 작성자는 계속 '운영진'으로 보입니다."
            : ADMIN_SAMPLE
              ? "공지 · 세션 · 행사를 포함한 모든 분류로, 회원 인증 없이 '운영진' 이름으로 게시합니다."
              : "공지 · 세션 · 행사 글을 회원 인증 없이 '운영진' 이름으로 게시합니다."
        }
      />
      <form ref={formRef} className={s.form} noValidate onSubmit={submit} aria-label={post ? 'Community 게시글 수정' : 'Community 게시글 작성'}>
        {formError && (
          <p className={s.formError} role="alert">
            <IconErrorMark />
            {formError}
          </p>
        )}
        <div className={s.formCard}>
          <RadioGroup<CommunityCategory>
            legend="분류"
            name="category"
            required
            options={(boardCategories('community') as CommunityCategory[]).map((c) => ({ value: c, label: c }))}
            value={draft.category}
            onChange={(v) => update('category', v)}
            help={categoryHelp(draft.category)}
            error={errors.category}
          />
          <TextField label="제목" required limit={TITLE_MAX_BYTES} limitUnit="byte" maxLength={TITLE_MAX_BYTES} value={draft.title} onChange={(e) => update('title', e.target.value)} error={errors.title} autoComplete="off" />
          {needsPeriod(draft.category) && (
            <fieldset className={s.period}>
              <legend>기간</legend>
              <div className={s.periodRow}>
                <DateTimeField label="시작일" required value={draft.startDate} onChange={(e) => update('startDate', e.target.value)} error={errors.startDate} />
                <DateTimeField label="종료일" required value={draft.endDate} min={draft.startDate || undefined} onChange={(e) => update('endDate', e.target.value)} error={errors.endDate} help="하루 행사면 시작일과 같은 날" />
              </div>
            </fieldset>
          )}
          <TextArea
            label="내용"
            required
            rows={10}
            limit={CONTENT_MAX_BYTES}
            limitUnit="byte"
            maxLength={CONTENT_MAX_BYTES}
            value={draft.content}
            onChange={(e) => update('content', e.target.value)}
            error={errors.content}
            help="일반 텍스트로 보입니다 (글자 서식 · 본문 이미지 없음). 한글 1자는 3byte, 영문 · 숫자는 1byte로 셉니다."
          />

          <div className={`${s.attachList} ${s.drop}`}>
            {full ? (
              <>
                <p ref={attachHeadRef} tabIndex={-1} className={s.attachHead}>
                  첨부파일 <span className="num">{draft.attachments.length}</span>/{ATTACHMENT_MAX}
                </p>
                <p className={s.attachLimit}>첨부파일은 게시글당 최대 {ATTACHMENT_MAX}개까지 올릴 수 있습니다. 다른 파일을 올리려면 목록에서 하나를 삭제해 주세요.</p>
              </>
            ) : (
              <>
                <p ref={attachHeadRef} tabIndex={-1} className="visually-hidden">
                  첨부파일 {draft.attachments.length}개
                </p>
                <FileDrop
                  label={`첨부파일 (${draft.attachments.length}/${ATTACHMENT_MAX})`}
                  rule={FILE_RULES.postAttachment}
                  value={null}
                  preview="file"
                  busy={!!uploading}
                  onSelect={(f) => void upload(f)}
                  error={uploadError ?? errors.attachments}
                  help={`PDF · JPG · PNG, 파일당 10MB 이하, 최대 ${ATTACHMENT_MAX}개. 이미지도 파일 이름으로만 보입니다.${sampleOnly(' 예시 화면이라 파일은 이 브라우저 안에만 있습니다.')}`}
                />
              </>
            )}
            {(draft.attachments.length > 0 || uploading) && (
              <ul className={s.attachList} aria-label="올린 첨부파일">
                {draft.attachments.map((f, i) => (
                  <li key={f.fileId} className={s.attach}>
                    <IconFile />
                    <span className={s.fileName}>{f.name}</span>
                    <span className={s.fileSize}>{fileSizeLabel(f.size)}</span>
                    <Button
                      ref={(el) => {
                        removeRefs.current[i] = el
                      }}
                      variant="secondary"
                      size="xs"
                      aria-label={`${f.name} 첨부 삭제`}
                      onClick={() => removeAttachment(i)}
                    >
                      삭제
                    </Button>
                  </li>
                ))}
                {uploading && (
                  <li className={s.attach} role="status">
                    <IconFile />
                    <span className={s.fileName}>{uploading}</span>
                    <span className={s.fileSize}>올리는 중…</span>
                  </li>
                )}
              </ul>
            )}
          </div>

          <p className={s.authorRow}>
            <span>
              작성자 <strong>운영진</strong>
            </span>
            <span>{post ? `수정한 계정(${me.name})은 내부 기록으로만 남습니다.` : `게시한 계정(${me.name})은 내부 기록으로만 남습니다.`}</span>
          </p>
        </div>
        <div className={s.formActions}>
          <Button variant="secondary" onClick={() => void cancel()} disabled={save.pending}>
            취소
          </Button>
          <Button type="submit" busy={save.pending} disabled={!!uploading}>
            {post ? '저장' : '게시'}
          </Button>
        </div>
      </form>
    </>
  )
}
