import { useQuery } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ATTACHMENT_MAX, CONTENT_MAX, MEMBER_POST, TITLE_MAX, type CommunityCategory, type PostRow } from '../data/boards/types'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { FILE_RULES } from '../data/common/fileRules'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_BOARD_FILES, ADMIN_BOARDS_LIVE } from '../sample'
import { adminPath, screenById } from '../screens'
import { Button, ButtonLink, DateTimeField, EmptyState, FileDrop, FileList, PageHeader, RadioGroup, TextArea, TextField, focusFirstInvalid, hasErrors, useToast } from '../ui'
import { useAction } from './useAction'
import { boardCategories } from './display'
import { PINNED_MAX } from './pageSize'
import { useLeaveGuard } from './useLeaveGuard'
import { draftOf, emptyDraft, isDirty, needsPeriod, toCommunityInput, validateDraft, weekdayOf, withStart, type CommunityDraft } from './writeForm'
import s from './boards.module.css'

/**
 * P-ABD-03 소식 쓰기 · 수정 (F-BRD-010).
 * - 공지 · 세션 · 행사를 '운영진' 이름으로 게시. 세션 · 행사는 기간이 꼭 있어야 한다
 * - 첨부: PDF · JPG · PNG, 파일당 10MB, 2개까지(API-BRD-015). 이미지도 파일 이름으로만 (예시 저장소는 이 브라우저 안에만 올린다)
 *   실제 서버(VITE_ADMIN_BOARDS=live)에는 일정 연결이 아직 없어 일정 안내를 숨긴다. 첨부 칸은 VITE_BOARD_FILES=live 도 켜야 보인다
 * - [취소] · 메뉴 · 뒤로 가기는 쓴 내용이 있으면 '저장하지 않고 나갈까요?' (useLeaveGuard)
 * - 게시하면 소식 목록으로 돌아가 새 글을 강조한다
 * - 수정 (F-BRD-010 2 · 3, API-BRD-016 · 017): 목록의 [수정](?id=)으로 열면 저장된 값을 채운다. 운영진 글만 (회원 글은 지우기만)
 */
export function CommunityWritePage() {
  const [params] = useSearchParams()
  const id = params.get('id')
  return id ? <EditPost id={id} /> : <PostForm key="new" />
}

function EditPost({ id }: { id: string }) {
  const repos = useAdminRepos()
  // 열 때마다 새로 받아(gcTime 0) 한 번만 채운다 (뒤에서 다시 불러와도 쓰던 칸을 덮지 않게: staleTime Infinity + key)
  const post = useQuery({ queryKey: adminKeys.section('boards', 'detail', id), queryFn: () => repos.boards.getPost(id), staleTime: Infinity, gcTime: 0, retry: false })
  const head = <PageHeader back={{ to: adminPath.community, label: '소식' }} title="소식 수정" />
  if (post.isPending)
    return (
      <div className={s.narrow}>
        {head}
        <p className={s.state} role="status">
          소식을 불러오는 중입니다.
        </p>
      </div>
    )
  if (post.isError || !post.data.byAdmin)
    return (
      <div className={s.narrow}>
        {head}
        <EmptyState
          title={post.isError ? errorMessage(post.error) : MEMBER_POST}
          description={post.isError ? '이미 삭제되었을 수 있습니다. 목록에서 다시 선택해 주세요.' : undefined}
          action={
            <ButtonLink variant="secondary" to={adminPath.community}>
              소식 목록으로 가기
            </ButtonLink>
          }
        />
      </div>
    )
  return <PostForm key={id} post={post.data} />
}

function PostForm({ post }: { post?: PostRow }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const navigate = useNavigate()
  const screen = screenById('P-ABD-03')
  const formRef = useRef<HTMLFormElement>(null)
  const removeRefs = useRef<(HTMLButtonElement | null)[]>([])
  const attachHeadRef = useRef<HTMLSpanElement>(null)

  const [initial] = useState<CommunityDraft>(() => (post ? draftOf(post) : emptyDraft()))
  const [draft, setDraft] = useState<CommunityDraft>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const dirty = isDirty(draft, initial)
  const guard = useLeaveGuard(dirty, !!post)

  const update = <K extends keyof CommunityDraft>(key: K, value: CommunityDraft[K]) => {
    setDraft((d) => (key === 'startDate' ? withStart(d, value as string) : { ...d, [key]: value }))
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
      toast.success(post ? '소식을 수정했습니다.' : '소식을 게시했습니다.')
      guard.allow()
      navigate(`${adminPath.community}?post=${encodeURIComponent(postId)}`)
    } catch (err) {
      if (isAdminRepoError(err) && err.fields) {
        setErrors(err.fields)
        requestAnimationFrame(() => focusFirstInvalid(formRef.current))
      } else setFormError(errorMessage(err))
    }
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

  const problems = Object.values(errors).filter(Boolean).length

  return (
    <div className={s.narrow}>
      <PageHeader back={{ to: adminPath.community, label: '소식' }} title={post ? '소식 수정' : screen.title} />
      <form ref={formRef} className={s.form} noValidate onSubmit={submit} aria-label={post ? '소식 수정' : '소식 쓰기'}>
        <RadioGroup<CommunityCategory>
          legend="분류"
          name="category"
          look="cards"
          columns={3}
          required
          options={(boardCategories('community') as CommunityCategory[]).map((c) => ({ value: c, label: c }))}
          value={draft.category}
          onChange={(v) => update('category', v)}
          help={`최신 공지 ${PINNED_MAX}개까지 목록 맨 위에 고정됩니다.${ADMIN_BOARDS_LIVE ? '' : ' 세션과 행사는 소개 페이지 일정에도 표시됩니다.'}`}
          error={errors.category}
        />
        <TextField label="제목" required limit={TITLE_MAX} value={draft.title} onChange={(e) => update('title', e.target.value)} error={errors.title} autoComplete="off" />
        {needsPeriod(draft.category) && (
          <div className={s.period}>
            <DateTimeField label="시작일" required value={draft.startDate} onChange={(e) => update('startDate', e.target.value)} error={errors.startDate} help={weekdayOf(draft.startDate)} />
            <DateTimeField
              label="종료일"
              required
              value={draft.endDate}
              min={draft.startDate || undefined}
              onChange={(e) => update('endDate', e.target.value)}
              error={errors.endDate}
              help={weekdayOf(draft.endDate) || '하루 일정이면 시작일과 같게 선택해 주세요.'}
            />
          </div>
        )}
        <TextArea
          label="내용"
          required
          rows={12}
          limit={CONTENT_MAX}
          value={draft.content}
          onChange={(e) => update('content', e.target.value)}
          error={errors.content}
          help={`글자만 입력할 수 있습니다.${ADMIN_BOARD_FILES ? ' 사진은 첨부파일로 추가해 주세요.' : ''}`}
        />
        {ADMIN_BOARD_FILES && (
          <FileDrop
            label="첨부파일"
            optional
            headRef={attachHeadRef}
            rule={FILE_RULES.postAttachment}
            value={null}
            full={draft.attachments.length + (uploading ? 1 : 0) >= ATTACHMENT_MAX}
            busy={!!uploading}
            onSelect={(f) => void upload(f)}
            error={uploadError ?? errors.attachments}
            help={`PDF, JPG, PNG 파일을 최대 ${ATTACHMENT_MAX}개, 개당 10MB까지 첨부할 수 있습니다.`}
            before={
              <FileList
                files={draft.attachments}
                label="첨부한 파일"
                uploading={uploading}
                onRemove={removeAttachment}
                removeRef={(i, el) => {
                  removeRefs.current[i] = el
                }}
              />
            }
          />
        )}
        <div className={s.formFoot}>
          {formError || problems > 0 ? (
            <p className={s.formError} role="alert">
              {formError ?? `확인이 필요한 항목이 ${problems}개 있습니다.`}
            </p>
          ) : (
            <p className={s.note}>홈페이지에는 작성자가 '운영진'으로 표시됩니다.</p>
          )}
          <div className={s.formActions}>
            <ButtonLink variant="ghost" to={adminPath.community}>
              취소
            </ButtonLink>
            <Button type="submit" busy={save.pending} disabled={!!uploading}>
              {post ? '수정한 내용 저장하기' : '소식 게시하기'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}
