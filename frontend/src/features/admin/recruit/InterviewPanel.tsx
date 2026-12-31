import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { trackLabel } from '@/features/apply/data/rules'
import { useAction } from '../boards/useAction'
import { leaveConfirm } from '../boards/useLeaveGuard'
import { useNow } from '../dashboard/useNow'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { INTERVIEW_DEFAULT_MIN, INTERVIEW_PLACE_MAX, INTERVIEW_STEP_MIN, validateInterview, type ApplicationDetail, type InterviewInput } from '../data/recruit/applications'
import { fromKstInput, toKstInput } from '../data/recruit/rounds'
import { useAdminRepos } from '../data/useAdminData'
import { Button, Callout, CheckGroup, DateTimeField, Dialog, SelectField, TextField, focusFirstInvalid, formatDateTimeLong, hasErrors, useConfirm, useToast } from '../ui'
import { weekdayHint } from './roundForm'
import { useAdmins } from './useAdmins'
import s from './setup.module.css'

interface Draft {
  date: string
  time: string
  minutes: string
  place: string
  ids: string[]
}
type Errors = Partial<Record<'date' | 'time' | 'minutes' | 'place' | 'ids', string>>

const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
/** 09:00~21:50 을 10분마다 + 지금 값 */
const times = (now: string) => {
  const list = Array.from({ length: 78 }, (_, i) => clock(540 + i * INTERVIEW_STEP_MIN))
  return [...new Set(now ? [...list, now] : list)].sort().map((t) => ({ value: t, label: t }))
}
const LENGTHS = Array.from({ length: 18 }, (_, i) => ({ value: String((i + 1) * 10), label: `${(i + 1) * 10}분` }))

const draftOf = (a: ApplicationDetail): Draft => {
  const iv = a.stages.INTERVIEW
  const [date = '', time = ''] = toKstInput(iv.interviewAt).split('T')
  return { date, time, minutes: String(iv.durationMin ?? INTERVIEW_DEFAULT_MIN), place: iv.location ?? '', ids: [...iv.interviewers] }
}

/**
 * 면접 일정 정하기 (F-RCT-007, API-RCT-021): 서류 합격자 한 명의 날짜 · 시각(10분 단위, 한국 시간) · 소요 시간 · 장소 · 면접관. 화면 오른쪽 판.
 * 같은 면접관의 다른 면접과 겹치면 서버가 막는다. 서류 결과 메일을 보낸 뒤 바꾸면 지원자에게 따로 알려야 한다고 말해 준다.
 */
export function InterviewPanel({ aid, onClose, onSaved }: { aid: string; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const repos = useAdminRepos()
  const detail = useQuery({ queryKey: adminKeys.section('recruit', 'application', aid), queryFn: () => repos.recruit.getApplication(aid) })
  if (detail.data) return <Editor a={detail.data} onClose={onClose} onSaved={onSaved} />
  return (
    <Dialog
      open
      onClose={onClose}
      size="side"
      title="면접 일정 정하기"
      footer={
        <Button variant="ghost" onClick={onClose}>
          닫기
        </Button>
      }
    >
      {detail.isError ? <Callout tone="danger">{errorMessage(detail.error)}</Callout> : <p role="status">불러오는 중입니다</p>}
    </Dialog>
  )
}

function Editor({ a, onClose, onSaved }: { a: ApplicationDetail; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const admins = useAdmins()
  const now = useNow()
  const bodyRef = useRef<HTMLDivElement>(null)
  const [initial] = useState(() => draftOf(a))
  const [draft, setDraft] = useState(initial)
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  const save = useAction(async (input: InterviewInput) => {
    const r = await repos.recruit.setInterview(a.aid, input)
    await onSaved()
    return r
  })

  const set = (next: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...next }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in next))))
  }
  const showErrors = (found: Errors) => {
    setErrors(found)
    requestAnimationFrame(() => focusFirstInvalid(bodyRef.current))
  }

  const asking = useRef(false)
  const close = async () => {
    if (save.pending || asking.current) return
    if (dirty) {
      asking.current = true
      const ok = await confirm(leaveConfirm(!!initial.date, '닫기'))
      asking.current = false
      if (!ok) return
    }
    onClose()
  }

  const startAt = draft.date && draft.time ? fromKstInput(`${draft.date}T${draft.time}`) : ''
  const past = !!startAt && Date.parse(startAt) < now

  const submit = async () => {
    setFormError(null)
    const input: InterviewInput = { startAt, durationMin: Number(draft.minutes), location: draft.place.trim(), interviewers: draft.ids }
    const e = validateInterview({ ...input, startAt: startAt || '2027-01-01T00:00:00+09:00' }, admins.active.map((u) => u.userId))
    const found: Errors = { ...(!draft.date && { date: '면접 날짜를 선택해 주세요.' }), ...(!draft.time ? { time: '시작 시각을 선택해 주세요.' } : e.startAt && { time: e.startAt }), ...(e.durationMin && { minutes: e.durationMin }), ...(e.location && { place: e.location }), ...(e.interviewers && { ids: e.interviewers }) }
    if (hasErrors(found)) return showErrors(found)
    try {
      const r = await save.run(input)
      toast.success(`${a.applicant.name}의 면접 일정을 저장했습니다. ${formatDateTimeLong(r.interviewAt)}${r.noticeRequired ? '. 서류 결과 메일을 이미 보냈으므로 바뀐 일정을 지원자에게 따로 알려 주세요.' : ''}`)
      onClose()
    } catch (err) {
      const f = isAdminRepoError(err) ? err.fields : undefined
      if (f?.interviewers || f?.startAt || f?.durationMin) showErrors({ ids: f.interviewers, time: f.startAt, minutes: f.durationMin })
      else setFormError(errorMessage(err))
    }
  }

  return (
    <Dialog
      open
      onClose={() => void close()}
      guarded={dirty}
      size="side"
      title={initial.date ? '면접 일정 수정' : '면접 일정 정하기'}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button variant="ghost" disabled={save.pending} onClick={() => void close()}>
            닫기
          </Button>
          <Button type="submit" busy={save.pending}>
            면접 일정 저장하기
          </Button>
        </>
      }
    >
      <div ref={bodyRef} className={s.form}>
        <p className={s.soft}>
          {a.applicant.name}, {trackLabel(a.track)}
        </p>
        {formError && <Callout tone="danger">{formError}</Callout>}
        <div className={s.slotRow}>
          <DateTimeField label="날짜" required value={draft.date} error={errors.date} help={weekdayHint(draft.date)} onChange={(e) => set({ date: e.target.value })} />
          <SelectField label="시작 시각" required placeholder="시각 선택" options={times(draft.time)} value={draft.time} error={errors.time} help="한국 시간입니다." onChange={(e) => set({ time: e.target.value })} />
          <SelectField label="소요 시간" options={LENGTHS} value={draft.minutes} error={errors.minutes} onChange={(e) => set({ minutes: e.target.value })} />
        </div>
        {past && <Callout>이미 지난 시각입니다. 날짜가 맞는지 확인해 주세요.</Callout>}
        <TextField label="장소" optional autoComplete="off" limit={INTERVIEW_PLACE_MAX} value={draft.place} error={errors.place} placeholder="예: 신공학관 회의실" onChange={(e) => set({ place: e.target.value })} />
        {admins.error ? (
          <Callout tone="danger">운영진 목록을 불러오지 못했습니다. {errorMessage(admins.error)}</Callout>
        ) : (
          <CheckGroup
            legend="면접관"
            // 이미 정한 면접관이 비활성으로 바뀌었으면 뺄 수 있게 함께 보인다
            options={admins.all.filter((u) => u.isActive || initial.ids.includes(u.userId)).map((u) => ({ value: u.userId, label: u.isActive ? u.name : `${u.name} (비활성)` }))}
            values={draft.ids}
            error={errors.ids}
            help={admins.loading ? '운영진 목록을 불러오는 중입니다.' : admins.active.length === 0 ? '활성 운영진이 없습니다. 사용자 화면에서 확인해 주세요.' : undefined}
            onChange={(ids) => set({ ids })}
          />
        )}
      </div>
    </Dialog>
  )
}
