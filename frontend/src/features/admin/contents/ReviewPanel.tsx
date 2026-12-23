import { useEffect, useId, useRef, useState } from 'react'
import { REVIEW_CONTENT_MAX } from '../data/contents/mockRepository'
import type { Review } from '../data/contents/types'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { FILE_RULES } from '../data/common/fileRules'
import { useAdminRepos } from '../data/useAdminData'
import { useAction } from '../boards/useAction'
import { leaveConfirm } from '../boards/useLeaveGuard'
import { GENERATION_OPTIONS } from '../projects/projectForm'
import { AdminImage, Button, Dialog, RadioGroup, SwitchRow, TextArea, TextField, focusFirstInvalid, hasErrors, useConfirm } from '../ui'
import { IconPerson } from '../ui/icons'
import { draftFromReview, emptyReviewDraft, reviewChanged, toReviewCreate, toReviewPatch, validateReviewForm, type ReviewDraft } from './reviewForm'
import { useFilePicker } from './useFilePicker'
import s from './contents.module.css'

/**
 * P-ACT-02 후기 추가 · 수정 (F-OPS-001, API-OPS-006 · 007). 목록 오른쪽에 뜨는 판.
 * - 사진(선택) · 기수 · 이름 · 파트 · 후기(200자) · 공개 여부(새 후기는 비공개로 시작: 동의를 확인하고 켠다)
 * - 사진은 고르면 미리보기만 바꾸고, 저장할 때 다른 칸과 함께 보낸다
 * - 수정은 바뀐 칸만 보낸다 (사진을 빼면 removePhoto). 바뀐 것이 없으면 요청 없이 닫는다
 * - 바뀐 것이 있는데 닫으면 '저장하지 않고 닫을까요?'. 오류는 판 안 글로 (바깥 토스트는 판이 열린 동안 읽히지 않는다)
 * 열 때마다 새로 그린다 (부르는 쪽이 열린 동안만 그린다): 추가는 빈 칸, 수정은 기존 값.
 */
export function ReviewPanel({ review, onClose, onSaved }: { review: Review | null; onClose: () => void; onSaved: (message: string) => void }) {
  const repos = useAdminRepos()
  const confirm = useConfirm()
  const editing = !!review
  const id = useId()
  const bodyRef = useRef<HTMLDivElement>(null)

  const [initial] = useState<ReviewDraft>(() => (review ? draftFromReview(review) : emptyReviewDraft()))
  const [draft, setDraft] = useState<ReviewDraft>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const dirty = reviewChanged(draft, initial)

  // 고른 사진의 미리보기 주소는 판이 닫히거나 다른 사진을 고르면 놓아준다
  const previews = useRef<string[]>([])
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const update = <K extends keyof ReviewDraft>(key: K, value: ReviewDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setErrors((e) => {
      if (!(key in e)) return e
      const next = { ...e }
      delete next[key]
      return next
    })
  }

  const pick = (file: File) => {
    setPhotoError(null)
    const url = URL.createObjectURL(file)
    previews.current.push(url)
    update('photo', { url, file })
  }
  const picker = useFilePicker(FILE_RULES.reviewPhoto, pick, setPhotoError)

  const save = useAction((d: ReviewDraft) => {
    if (!review) return repos.contents.addReview(toReviewCreate(d))
    const patch = toReviewPatch(review, d)
    return patch ? repos.contents.updateReview(review.reviewId, patch) : Promise.resolve(null)
  })

  const asking = useRef(false)
  const close = async () => {
    if (save.pending || asking.current) return
    if (dirty) {
      asking.current = true
      const ok = await confirm(leaveConfirm(editing, '닫기'))
      asking.current = false
      if (!ok) return
    }
    onClose()
  }

  const submit = async () => {
    setFormError(null)
    const found = validateReviewForm(draft)
    setErrors(found)
    if (hasErrors(found)) {
      requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
      return
    }
    try {
      const saved = await save.run(draft)
      if (!saved) return onClose()
      onSaved(`${saved.name}의 후기를 ${editing ? '수정' : '추가'}했습니다.${saved.isPublic ? '' : ' 비공개 상태라 홈페이지에는 표시되지 않습니다.'}`)
    } catch (e) {
      if (isAdminRepoError(e) && e.fields) {
        setErrors(e.fields)
        requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
      } else setFormError(errorMessage(e))
    }
  }

  return (
    <Dialog
      open
      onClose={() => void close()}
      guarded={dirty}
      size="side"
      title={editing ? '후기 수정' : '후기 추가'}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="ghost" onClick={() => void close()} disabled={save.pending}>
            닫기
          </Button>
          <Button type="submit" busy={save.pending}>
            {editing ? '수정한 내용 저장하기' : '후기 추가하기'}
          </Button>
        </>
      }
    >
      <div ref={bodyRef} className={s.form}>
        {formError && (
          <p className={s.alert} role="alert">
            {formError}
          </p>
        )}
        <div className={s.photoField} role="group" aria-labelledby={`${id}-photo`}>
          <p id={`${id}-photo`} className={s.label}>
            사진 <span className={s.optional}>(선택)</span>
          </p>
          <div className={s.photoRow}>
            <span className={s.photoBig}>{draft.photo ? <AdminImage src={draft.photo.url} alt="" /> : <IconPerson />}</span>
            <Button variant="secondary" aria-describedby={`${id}-photo-help`} onClick={picker.open}>
              {draft.photo ? '사진 바꾸기' : '사진 선택하기'}
            </Button>
            {draft.photo && (
              <Button variant="ghost" aria-label="사진 삭제" onClick={() => update('photo', null)}>
                삭제
              </Button>
            )}
          </div>
          {photoError && (
            <p className={s.alert} role="alert">
              {photoError}
            </p>
          )}
          <p id={`${id}-photo-help`} className={s.note}>
            JPG, PNG 파일을 2MB까지 올릴 수 있습니다.
          </p>
          {picker.input}
        </div>
        <RadioGroup legend="활동한 기수" name="review-cohort" look="chips" required options={GENERATION_OPTIONS} value={draft.cohort || null} onChange={(v) => update('cohort', v)} error={errors.cohort} />
        <div className={s.row2}>
          <TextField label="이름" required value={draft.name} onChange={(e) => update('name', e.target.value)} error={errors.name} help="공개할 이름을 입력해 주세요." autoComplete="off" />
          <TextField label="파트" required value={draft.part} onChange={(e) => update('part', e.target.value)} error={errors.part} placeholder="Frontend" autoComplete="off" />
        </div>
        <TextArea label="후기" required rows={5} limit={REVIEW_CONTENT_MAX} value={draft.content} onChange={(e) => update('content', e.target.value)} error={errors.content} />
        <SwitchRow label="홈페이지에 공개" description="본인이 공개에 동의한 후기만 공개해 주세요." checked={draft.isPublic} onChange={(v) => update('isPublic', v)} />
      </div>
    </Dialog>
  )
}
