import { useRef, useState } from 'react'
import { trackLabel } from '@/features/apply/data/rules'
import { useAction } from '../boards/useAction'
import { leaveConfirm } from '../boards/useLeaveGuard'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { ROUND_TITLE_MAX, TRACKS, roundDetailsHidden, roundState, type Recruitment } from '../data/recruit/rounds'
import { useAdminRepos } from '../data/useAdminData'
import { CURRENT_COHORT } from '../data/users/rules'
import { Button, Callout, CheckGroup, DateTimeField, Dialog, Facts, SelectField, TextArea, TextField, focusFirstInvalid, formatDateTimeLong, hasErrors, useConfirm } from '../ui'
import { emptyRound, fromRound, overlapNotice, roundChanged, roundPatch, timeOptions, toRoundErrors, toRoundInput, validateRound, weekdayHint, type RoundDraft, type RoundErrors } from './roundForm'
import s from './setup.module.css'

const TRACK_OPTIONS = TRACKS.map((t) => ({ value: t as string, label: trackLabel(t) }))
const HAS_APPLICANTS = '접수된 지원서가 있어 바꿀 수 없습니다.'
/** 목록 API(006)가 파트와 안내문을 주지 않아 저장된 값을 모를 때 */
const HIDDEN = '저장된 내용을 불러올 수 없어 비어 있습니다. 비워 두면 바뀌지 않습니다.'

/**
 * 모집 회차 만들기 · 수정 (API-RCT-007 · 008). 화면 오른쪽에 뜨는 판. 열 때마다 새로 그린다.
 * 지원서가 있으면 기수와 파트를, 모집을 시작했으면 시작 시각을 바꿀 수 없다. 기수를 바꾸면 회차 ID(rct_기수)도 바뀐다.
 */
export function RoundPanel({ round, rounds, now, refresh, onClose, onSaved }: { round: Recruitment | null; rounds: readonly Recruitment[]; now: number; refresh: () => Promise<unknown>; onClose: () => void; onSaved: (message: string, rid: string) => void }) {
  const repos = useAdminRepos()
  const confirm = useConfirm()
  const bodyRef = useRef<HTMLDivElement>(null)
  const [initial] = useState<RoundDraft>(() => (round ? fromRound(round) : emptyRound(Math.max(CURRENT_COHORT, ...rounds.map((r) => r.cohort)) + 1)))
  const [draft, setDraft] = useState<RoundDraft>(initial)
  const [errors, setErrors] = useState<RoundErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const dirty = roundChanged(draft, initial)

  const applied = !!round && round.applicationCount > 0
  const began = !!round && roundState(round, now) === 'OPEN'
  const hidden = roundDetailsHidden(round)
  const overlap = overlapNotice(draft, rounds.filter((r) => r.rid !== round?.rid), now)

  const update = <K extends keyof RoundDraft>(key: K, value: RoundDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    const field = key === 'startTime' ? 'startDate' : key === 'endTime' ? 'endDate' : key
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }))
  }
  const showErrors = (found: RoundErrors) => {
    setErrors(found)
    requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
  }

  const save = useAction(async (d: RoundDraft) => {
    const input = toRoundInput(d)
    if (!round) {
      const r = await repos.recruit.createRecruitment(input)
      await refresh()
      return { rid: r.rid, message: `${input.title} 회차를 만들었습니다. 이어서 지원서 질문을 작성해 주세요.` }
    }
    const patch = roundPatch(round, input)
    if (!patch) return null
    const r = await repos.recruit.updateRecruitment(round.rid, patch)
    await refresh()
    return { rid: r.rid, message: `${r.title}의 정보를 수정했습니다.` }
  })

  const asking = useRef(false)
  const close = async () => {
    if (save.pending || asking.current) return
    if (dirty) {
      asking.current = true
      const ok = await confirm(leaveConfirm(!!round, '닫기'))
      asking.current = false
      if (!ok) return
    }
    onClose()
  }

  const submit = async () => {
    setFormError(null)
    const found = validateRound(draft, round, now)
    if (hasErrors(found)) return showErrors(found)
    try {
      const saved = await save.run(draft)
      if (saved) onSaved(saved.message, saved.rid)
      else onClose()
    } catch (e) {
      if (isAdminRepoError(e) && e.fields) showErrors(toRoundErrors(e.fields))
      else setFormError(errorMessage(e))
    }
  }

  const cohort = Number(draft.cohort)
  return (
    <Dialog
      open
      onClose={() => void close()}
      guarded={dirty}
      size="side"
      title={round ? '회차 정보 수정' : '모집 회차 만들기'}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="ghost" onClick={() => void close()} disabled={save.pending}>
            닫기
          </Button>
          <Button type="submit" busy={save.pending}>
            {round ? '수정한 내용 저장하기' : `${cohort > 0 ? `${cohort}기 ` : ''}회차 만들기`}
          </Button>
        </>
      }
    >
      <div ref={bodyRef} className={s.form}>
        {formError && <Callout tone="danger">{formError}</Callout>}
        <div className={s.cohortRow}>
          <TextField label="기수" required unit="기" inputMode="numeric" autoComplete="off" value={draft.cohort} disabled={applied} error={errors.cohort} help={applied ? HAS_APPLICANTS : '숫자만 입력해 주세요.'} onChange={(e) => update('cohort', e.target.value.replace(/\D/g, '').slice(0, 2))} />
          <TextField label="모집 제목" required limit={ROUND_TITLE_MAX} autoComplete="off" value={draft.title} error={errors.title} onChange={(e) => update('title', e.target.value)} />
        </div>
        <div className={s.dateRow}>
          <DateTimeField label="모집 시작 날짜" required value={draft.startDate} disabled={began} error={errors.startDate} help={began ? '이미 시작한 모집이라 바꿀 수 없습니다.' : weekdayHint(draft.startDate)} onChange={(e) => update('startDate', e.target.value)} />
          <SelectField label="시작 시각" options={timeOptions(draft.startTime)} value={draft.startTime} disabled={began} help="한국 시간입니다." onChange={(e) => update('startTime', e.target.value)} />
        </div>
        <div className={s.dateRow}>
          <DateTimeField label="모집 마감 날짜" required value={draft.endDate} error={errors.endDate} help={weekdayHint(draft.endDate)} onChange={(e) => update('endDate', e.target.value)} />
          <SelectField label="마감 시각" options={timeOptions(draft.endTime)} value={draft.endTime} help="이 시각까지 제출한 지원서를 받습니다." onChange={(e) => update('endTime', e.target.value)} />
        </div>
        {overlap && <Callout>{overlap}</Callout>}
        <CheckGroup legend="지원 파트" options={TRACK_OPTIONS} values={draft.tracks} disabled={applied} error={errors.tracks} help={applied ? `${hidden ? '저장된 파트를 불러올 수 없어 비어 있습니다. ' : ''}${HAS_APPLICANTS}` : hidden ? HIDDEN : undefined} onChange={(v) => update('tracks', v)} />
        <TextArea label="모집 안내문" optional rows={3} value={draft.notice} error={errors.notice} help={hidden ? HIDDEN : '지원서 첫 화면의 제목 아래에 표시됩니다.'} onChange={(e) => update('notice', e.target.value)} />
      </div>
    </Dialog>
  )
}

/** 마감한 회차는 고치지 않고 보기만 한다 */
export function RoundInfoPanel({ round, onClose }: { round: Recruitment; onClose: () => void }) {
  return (
    <Dialog
      open
      onClose={onClose}
      size="side"
      title="회차 정보"
      footer={
        <Button variant="ghost" onClick={onClose}>
          닫기
        </Button>
      }
    >
      <p className={s.closedNote}>마감한 회차라 수정할 수 없습니다.</p>
      <Facts
        items={[
          ['기수', `${round.cohort}기`],
          ['모집 제목', round.title],
          ['모집 시작', formatDateTimeLong(round.applyStartAt)],
          ['모집 마감', formatDateTimeLong(round.applyEndAt)],
          round.tracks.length > 0 && ['지원 파트', round.tracks.map(trackLabel).join(', ')],
          ['지원자', `${round.applicationCount.toLocaleString()}명`],
          !!round.noticeMarkdown && ['모집 안내문', <span key="n" className={s.pre}>{round.noticeMarkdown}</span>],
        ]}
      />
    </Dialog>
  )
}
