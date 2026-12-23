import { useRef, useState } from 'react'
import { trackLabel } from '@/features/apply/data/rules'
import { errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import { fromKstInput, toKstInput, TRACKS, roundDetailsHidden, validateRoundEdit, type Recruitment, type RecruitmentInput, type RecruitmentPatch } from '../data/recruit/rounds'
import { Checkbox, DateTimeField, Dialog, TextArea, TextField, focusFirstInvalid } from '../ui'
import { IconErrorMark } from '../ui/icons'
import { Button, DialogError } from './badges'
import { useAction } from './hooks'
import s from './recruit.module.css'

interface Draft {
  cohort: string
  title: string
  start: string
  end: string
  tracks: string[]
  notice: string
}

const toInput = (d: Draft): RecruitmentInput => ({
  cohort: Number(d.cohort),
  title: d.title.trim(),
  applyStartAt: fromKstInput(d.start),
  applyEndAt: fromKstInput(d.end, { end: true }),
  tracks: TRACKS.filter((t) => d.tracks.includes(t)),
  noticeMarkdown: d.notice.trim(),
})

/** 수정: 바뀐 칸만 (API-RCT-008) */
function diff(r: Recruitment, next: RecruitmentInput): RecruitmentPatch {
  const p: RecruitmentPatch = {}
  if (next.cohort !== r.cohort) p.cohort = next.cohort
  if (next.title !== r.title) p.title = next.title
  if (toKstInput(next.applyStartAt) !== toKstInput(r.applyStartAt)) p.applyStartAt = next.applyStartAt
  if (toKstInput(next.applyEndAt) !== toKstInput(r.applyEndAt)) p.applyEndAt = next.applyEndAt
  if (next.tracks.join() !== r.tracks.join()) p.tracks = next.tracks
  if (next.noticeMarkdown !== r.noticeMarkdown) p.noticeMarkdown = next.noticeMarkdown
  return p
}

/**
 * 모집 회차 만들기 · 수정 팝업 (API-RCT-007 · 008).
 * 기수 · 모집 제목 · 지원 기간(한국 시간) · 지원 파트(정해진 목록에서, 2026-12-14 결정) · 모집 안내문.
 * 지원서가 있는 회차는 기수를 바꿀 수 없다 (COHORT_LOCKED). 기수를 바꾸면 회차 ID(rct_{기수})도 바뀐다.
 */
export function RoundDialog({ round, nextCohort, onClose, onSaved }: { round: Recruitment | null; nextCohort: number; onClose: () => void; onSaved: (message: string, rid: string) => void }) {
  const repos = useAdminRepos()
  const bodyRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<Draft>(() =>
    round
      ? { cohort: String(round.cohort), title: round.title, start: toKstInput(round.applyStartAt), end: toKstInput(round.applyEndAt), tracks: [...round.tracks], notice: round.noticeMarkdown }
      : { cohort: String(nextCohort), title: `${nextCohort}기 멤버 모집`, start: '', end: '', tracks: ['FE', 'BE', 'AI', 'DESIGN'], notice: '' },
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const cohortLocked = !!round && round.applicationCount > 0
  const hidden = roundDetailsHidden(round)

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    const field = { cohort: 'cohort', title: 'title', start: 'applyStartAt', end: 'applyEndAt', tracks: 'tracks', notice: 'noticeMarkdown' }[key]
    setErrors((e) => {
      if (!(field in e)) return e
      const next = { ...e }
      delete next[field]
      return next
    })
  }

  const save = useAction(async (d: Draft) => {
    const input = toInput(d)
    if (!round) {
      const r = await repos.recruit.createRecruitment(input)
      return { rid: r.rid, message: `${input.title} 회차를 만들었습니다. 이제 지원폼 질문과 평가 기준을 정해 주세요.` }
    }
    const patch = diff(round, input)
    if (!Object.keys(patch).length) return { rid: round.rid, message: '' }
    const r = await repos.recruit.updateRecruitment(round.rid, patch)
    return { rid: r.rid, message: `${r.title} 회차를 저장했습니다.${r.rid !== round.rid ? ` 회차 ID가 ${r.rid}로 바뀌었습니다.` : ''}` }
  })

  const submit = async () => {
    setFormError(null)
    const found = validateRoundEdit(round, toInput(draft))
    setErrors(found)
    if (Object.keys(found).length) return requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
    try {
      const r = await save.run(draft)
      if (!r.message) return onClose()
      onSaved(r.message, r.rid)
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
      onClose={onClose}
      size="md"
      title={round ? '모집 회차 수정' : '모집 회차 만들기'}
      description={round ? '바꾼 칸만 저장합니다. 기간을 바꾸면 지원 가능 여부도 새 기간으로 계산합니다.' : '만든 회차는 준비 중으로 시작합니다. 지원폼을 게시한 뒤 [게시 예약]을 누르면 기간에 맞춰 모집이 열립니다.'}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.pending}>
            취소
          </Button>
          <Button type="submit" busy={save.pending}>
            {round ? '저장' : '만들기'}
          </Button>
        </>
      }
    >
      <div ref={bodyRef} className={s.roundForm}>
        <DialogError message={formError} />
        <div className={s.roundGrid}>
          <TextField
            label="기수"
            required
            type="number"
            inputMode="numeric"
            min={1}
            max={99}
            value={draft.cohort}
            disabled={cohortLocked}
            error={errors.cohort}
            help={cohortLocked ? '지원서가 있는 회차라 바꿀 수 없습니다.' : '숫자만. 회차 ID는 rct_기수'}
            onChange={(e) => update('cohort', e.target.value)}
          />
          <TextField label="모집 제목" required value={draft.title} limit={60} error={errors.title} onChange={(e) => update('title', e.target.value)} autoComplete="off" />
        </div>
        <div className={s.roundGrid}>
          <DateTimeField label="지원 시작" required kind="datetime-local" value={draft.start} error={errors.applyStartAt} help="한국 시간" onChange={(e) => update('start', e.target.value)} />
          <DateTimeField label="지원 마감" required kind="datetime-local" value={draft.end} error={errors.applyEndAt} help="한국 시간 · 그 분 59초까지" onChange={(e) => update('end', e.target.value)} />
        </div>
        <fieldset className={s.trackPick} aria-invalid={errors.tracks ? true : undefined} aria-describedby={errors.tracks ? 'round-tracks-error' : undefined}>
          <legend className={s.optionsLegend}>
            지원 파트
            <span className={s.req} aria-hidden="true">
              필수
            </span>
          </legend>
          <div className={s.trackChecks}>
            {TRACKS.map((t) => (
              <Checkbox key={t} label={trackLabel(t)} checked={draft.tracks.includes(t)} onChange={(e) => update('tracks', e.target.checked ? [...draft.tracks, t] : draft.tracks.filter((x) => x !== t))} />
            ))}
          </div>
          {hidden && <p className={s.sub}>저장된 지원 파트를 아직 불러올 수 없어 비어 보입니다. 그대로 두면 바뀌지 않고, 고르면 고른 파트로 바뀝니다.</p>}
          {errors.tracks && (
            <p id="round-tracks-error" className={s.fieldError}>
              <IconErrorMark />
              {errors.tracks}
            </p>
          )}
        </fieldset>
        <TextArea label="모집 안내문" rows={4} value={draft.notice} onChange={(e) => update('notice', e.target.value)} help={hidden ? '저장된 안내문을 아직 불러올 수 없어 비어 보입니다. 그대로 두면 바뀌지 않고, 적으면 적은 내용으로 바뀝니다.' : '선택. 지원서 맨 위에 보입니다 (Markdown).'} />
      </div>
    </Dialog>
  )
}
