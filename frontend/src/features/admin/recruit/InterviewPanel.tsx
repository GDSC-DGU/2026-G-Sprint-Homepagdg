import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { adminKeys, errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import { INTERVIEW_DEFAULT_MIN, INTERVIEW_STEP_MIN, validateInterview, type ApplicationDetail } from '../data/recruit/applications'
import { kstDateTime } from '../data/recruit/rules'
import { fromKstInput, toKstInput } from '../data/recruit/rounds'
import { Checkbox, DateTimeField, Panel, StatusBadge, TextField, useToast } from '../ui'
import { IconErrorMark, IconLock } from '../ui/icons'
import { useAction } from './hooks'
import { Button } from './badges'
import s from './recruit.module.css'

/**
 * 면접 일정 (F-RCT-007, API-RCT-021): 서류 합격자 한 명씩 시각(10분 단위 · 한국 시간) · 면접 시간(기본 30분) · 장소 · 면접관(활성 운영진 1명 이상).
 * 같은 면접관의 다른 면접과 시간이 겹치면 서버가 막는다 (전체 일정표 API 는 없음, 2026-12-14 결정).
 * 서류 결과 메일을 보낸 뒤 일정을 바꾸면 변경 안내가 필요하다고 알려 준다 (안내는 운영진이 따로). 면접 결과 메일을 보낸 뒤에는 바꿀 수 없다.
 */
export function InterviewPanel({ a }: { a: ApplicationDetail }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const iv = a.stages.INTERVIEW
  const admins = useQuery({ queryKey: adminKeys.section('users', 'list', { role: 'ADMIN', pageSize: 100 }), queryFn: () => repos.users.list({ role: 'ADMIN', pageSize: 100 }) })
  const active = (admins.data?.items ?? []).filter((u) => u.isActive)
  const nameOf = (id: string) => admins.data?.items.find((u) => u.userId === id)?.name ?? '운영진'

  const [start, setStart] = useState(toKstInput(iv.interviewAt))
  const [duration, setDuration] = useState(String(iv.durationMin ?? INTERVIEW_DEFAULT_MIN))
  const [location, setLocation] = useState(iv.location ?? '')
  const [ids, setIds] = useState<string[]>(iv.interviewers)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useAction(() => repos.recruit.setInterview(a.aid, { startAt: fromKstInput(start), durationMin: Number(duration), location, interviewers: ids }))
  // 저장된 일정이 바뀌면(결과 변경으로 비움 등) 입력도 맞춘다
  const savedKey = `${iv.interviewAt}|${iv.durationMin}|${iv.location}|${iv.interviewers.join()}`
  const [seen, setSeen] = useState(savedKey)
  if (seen !== savedKey) {
    setSeen(savedKey)
    setStart(toKstInput(iv.interviewAt))
    setDuration(String(iv.durationMin ?? INTERVIEW_DEFAULT_MIN))
    setLocation(iv.location ?? '')
    setIds(iv.interviewers)
  }

  const editable = !iv.resultFixed
  const end = iv.interviewAt && iv.durationMin ? new Date(Date.parse(iv.interviewAt) + iv.durationMin * 60_000).toISOString() : null

  const submit = async () => {
    const found = start ? validateInterview({ startAt: fromKstInput(start), durationMin: Number(duration), location, interviewers: ids }, active.map((u) => u.userId)) : { startAt: '면접 시각을 골라 주세요.' }
    setErrors(found)
    if (Object.keys(found).length) return
    try {
      const r = await save.run()
      toast.success(`면접 일정을 저장했습니다: ${kstDateTime(r.interviewAt)} · ${ids.map(nameOf).join(', ')}${r.noticeRequired ? '. 서류 결과 메일을 이미 보냈습니다. 바뀐 일정은 지원자에게 따로 안내해 주세요.' : ''}`)
    } catch (e) {
      if (isAdminRepoError(e) && e.fields) setErrors(e.fields)
      toast.error(errorMessage(e))
    }
  }

  return (
    <Panel title="면접 일정" description={`시각은 ${INTERVIEW_STEP_MIN}분 단위 · 한국 시간입니다. 같은 면접관의 면접이 겹치면 저장되지 않습니다.`}>
      <p className={s.currentResult}>
        {iv.interviewAt ? (
          <>
            <StatusBadge tone="success">지정됨</StatusBadge>
            <span>
              <span className="num">{kstDateTime(iv.interviewAt)}</span>
              {end && (
                <>
                  {' '}
                  – <span className="num">{kstDateTime(end).slice(-5)}</span>
                </>
              )}{' '}
              · {iv.interviewers.map(nameOf).join(', ')}
              {iv.location && ` · ${iv.location}`}
            </span>
          </>
        ) : (
          <StatusBadge tone="warning">면접 일정 미정</StatusBadge>
        )}
      </p>
      {!editable && (
        <p className={s.lockLine}>
          <IconLock className={s.inlineIcon} />
          면접 결과 메일을 보내 일정을 바꿀 수 없습니다.
        </p>
      )}
      {editable && (
        <form
          className={s.interviewForm}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div className={s.interviewGrid}>
            <DateTimeField label="면접 시각" required kind="datetime-local" stepMinutes={INTERVIEW_STEP_MIN} value={start} error={errors.startAt} help="10분 단위" onChange={(e) => setStart(e.target.value)} />
            <TextField
              label="면접 시간 (분)"
              type="number"
              inputMode="numeric"
              min={10}
              max={180}
              step={10}
              value={duration}
              error={errors.durationMin}
              help="기본 30분"
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>
          <TextField label="장소" value={location} placeholder="예: 신공학관 회의실" autoComplete="off" onChange={(e) => setLocation(e.target.value)} />
          <fieldset className={s.questionPick} aria-invalid={errors.interviewers ? true : undefined} aria-describedby={errors.interviewers ? `iv-${a.aid}-error` : undefined}>
            <legend className={s.optionsLegend}>
              면접관
              <span className={s.req} aria-hidden="true">
                필수
              </span>
            </legend>
            {admins.isPending ? (
              <p className={s.muted}>운영진 목록을 불러오는 중입니다…</p>
            ) : active.length === 0 ? (
              <p className={s.muted}>활성 운영진이 없습니다. 사용자 관리에서 확인해 주세요.</p>
            ) : (
              <div className={s.questionChecks}>
                {active.map((u) => (
                  <Checkbox key={u.userId} label={u.name} checked={ids.includes(u.userId)} onChange={(e) => setIds(e.target.checked ? [...ids, u.userId] : ids.filter((x) => x !== u.userId))} />
                ))}
              </div>
            )}
            {errors.interviewers && (
              <p id={`iv-${a.aid}-error`} className={s.fieldError}>
                <IconErrorMark />
                {errors.interviewers}
              </p>
            )}
          </fieldset>
          <div className={s.formActions}>
            <Button type="submit" busy={save.pending}>
              면접 일정 저장
            </Button>
          </div>
        </form>
      )}
    </Panel>
  )
}
