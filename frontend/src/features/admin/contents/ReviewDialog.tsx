import { useEffect, useId, useRef, useState } from 'react'
import { REVIEW_CONTENT_MAX } from '../data/contents/mockRepository'
import type { Review } from '../data/contents/types'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { FILE_RULES } from '../data/common/fileRules'
import { useAdminRepos } from '../data/useAdminData'
import { useAction } from '../boards/useAction'
import { GENERATION_OPTIONS } from '../projects/projectForm'
import { AdminImage, Button, Checkbox, Dialog, SelectField, TextArea, TextField, focusFirstInvalid, hasErrors } from '../ui'
import { IconErrorMark } from '../ui/icons'
import { draftFromReview, emptyReviewDraft, toReviewCreate, toReviewPatch, validateReviewForm, type ReviewDraft } from './reviewForm'
import { DefaultAvatar } from './shared'
import { useFilePicker } from './useFilePicker'
import s from './contents.module.css'

/**
 * P-ACT-02 리뷰 추가 · 수정 팝업 (F-OPS-001, API-OPS-006 · 007).
 * - 사진(선택) · 기수 · 이름 · 트랙/파트 · 후기(200자) · 공개 여부(새 리뷰는 공개)
 * - [사진 선택]: JPG · PNG 2MB 이하. 고르면 미리보기만 바꾸고, [저장]할 때 다른 칸과 함께 보낸다
 * - 수정은 바뀐 칸만 보낸다 (사진을 빼면 removePhoto). 바뀐 것이 없으면 요청 없이 닫는다
 * - 오류는 팝업 안 글로 (바깥 토스트는 팝업이 열린 동안 읽히지 않는다). 저장하면 닫고 결과 토스트
 * 열 때마다 새로 그린다 (부르는 쪽이 열린 동안만 그린다): 추가는 빈 칸, 수정은 기존 값.
 */
export function ReviewDialog({ review, onClose, onSaved }: { review: Review | null; onClose: () => void; onSaved: (message: string) => void }) {
  const repos = useAdminRepos()
  const editing = !!review
  const formId = useId()
  const bodyRef = useRef<HTMLDivElement>(null)

  const [draft, setDraft] = useState<ReviewDraft>(() => (review ? draftFromReview(review) : emptyReviewDraft()))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)

  // 고른 사진의 미리보기 주소는 팝업이 닫히거나 다른 사진을 고르면 놓아준다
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
      onSaved(editing ? `${saved.name}의 리뷰를 저장했습니다.${saved.isPublic ? '' : ' 비공개라 홈에는 보이지 않습니다.'}` : `${saved.name}의 리뷰를 추가했습니다.${saved.isPublic ? ' 홈 리뷰 영역에 보입니다.' : ' 비공개로 저장해 홈에는 보이지 않습니다.'}`)
    } catch (e) {
      if (isAdminRepoError(e) && e.fields) {
        setErrors(e.fields)
        requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
      } else if (isAdminRepoError(e) && e.code === 'VALIDATION' && /사진/.test(e.message)) setPhotoError(e.message)
      else setFormError(errorMessage(e))
    }
  }

  const photoHelp = `${formId}-photo-help`
  const photoErr = `${formId}-photo-error`

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      title={editing ? '리뷰 수정' : '리뷰 추가'}
      description="후기 주인공의 동의를 받은 후기만 등록합니다."
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.pending}>
            취소
          </Button>
          <Button type="submit" busy={save.pending}>
            저장
          </Button>
        </>
      }
    >
      <div ref={bodyRef} className={s.dialogForm}>
        {formError && (
          <p className={s.fieldError} role="alert">
            <IconErrorMark />
            {formError}
          </p>
        )}
        <div className={s.photoField} role="group" aria-labelledby={`${formId}-photo-label`}>
          <span id={`${formId}-photo-label`} className={s.photoLabel}>
            사진 <span className={s.optional}>선택</span>
          </span>
          <div className={s.photoRow}>
            <span className={s.photoBig}>{draft.photo ? <AdminImage src={draft.photo.url} alt="" /> : <DefaultAvatar />}</span>
            <div className={s.photoSide}>
              <div className={s.photoButtons}>
                <Button variant="secondary" aria-describedby={[photoHelp, photoError && photoErr].filter(Boolean).join(' ')} onClick={picker.open}>
                  {draft.photo ? '사진 다시 선택' : '사진 선택'}
                </Button>
                {draft.photo && (
                  <Button variant="ghost" onClick={() => update('photo', null)}>
                    사진 빼기
                  </Button>
                )}
              </div>
              <p id={photoHelp} className={s.fieldHelp}>
                {draft.photo ? '원형으로 보입니다. ' : '사진이 없으면 기본 이미지가 보입니다. '}JPG · PNG, 2MB 이하. [저장]할 때 함께 올라갑니다.
              </p>
              {photoError && (
                <p id={photoErr} className={s.fieldError} role="alert">
                  <IconErrorMark />
                  {photoError}
                </p>
              )}
            </div>
          </div>
          {picker.input}
        </div>
        <div className={s.row2}>
          <SelectField label="기수" required placeholder="기수 선택" options={GENERATION_OPTIONS} value={draft.cohort} onChange={(e) => update('cohort', e.target.value)} error={errors.cohort} help="활동한 기수. 홈 카드에 'N기 · 파트'로 보입니다." />
          <TextField label="이름" required value={draft.name} onChange={(e) => update('name', e.target.value)} error={errors.name} placeholder="본인이 고른 표기 (실명 · 성만 · 이니셜)" autoComplete="off" />
        </div>
        <TextField label="트랙 / 파트" required value={draft.part} onChange={(e) => update('part', e.target.value)} error={errors.part} placeholder="예: Frontend · Backend · AI/ML · Product Design" autoComplete="off" />
        <TextArea label="후기" required rows={5} limit={REVIEW_CONTENT_MAX} value={draft.content} onChange={(e) => update('content', e.target.value)} error={errors.content} help={`${REVIEW_CONTENT_MAX}자 이하`} />
        <Checkbox label="홈에 공개" description="끄면 홈에서 바로 숨깁니다. 이 목록에는 그대로 남습니다." checked={draft.isPublic} onChange={(e) => update('isPublic', e.target.checked)} />
      </div>
    </Dialog>
  )
}
