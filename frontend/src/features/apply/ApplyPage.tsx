import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PLACE_BY_ID } from '@/config/places'
import { DEV_SWITCH } from '@/config/site'
import { RECRUITING } from '@/content'
import { APPLY_STATE, APPLY_TOP } from '@/content/apply'
import { recruitStatus } from '@/content/recruitingStatus'
import { Failed } from '@/features/common/Notice'
import { DevSwitch } from '@/features/pages/recruits/DevSwitch'
import { readPreview, sampleStatus } from '@/features/pages/recruits/view'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useToday } from '@/hooks/useToday'
import { ApplyClosed } from './ApplyClosed'
import { ApplyDone } from './ApplyDone'
import { ApplyForm } from './ApplyForm'
import { APPLY_SAMPLE, useApplicationForm, useCurrentRecruitment } from './data/applyRepo'
import { ApplyError } from './data/repository'
import { closedReason } from './data/rules'
import type { ApplicationResult, CurrentRecruitment } from './data/types'
import s from './apply.module.css'

const DEV_STATES = [
  { value: 'open', label: '모집 중 (예시)' },
  { value: 'closed', label: '모집 기간 아님' },
]

/** 글이 나올 자리. 0.3초 안에 끝나면 보이지 않는다 */
function Loading() {
  return (
    <div className={`${s.page} ${s.loading}`} role="status">
      <span className="visually-hidden">{APPLY_STATE.loading}</span>
      {[100, 46, 72, 100, 100, 100].map((w, i) => (
        <span key={i} style={{ width: `${w}%` }} data-tall={i > 2 || undefined} aria-hidden="true" />
      ))}
    </div>
  )
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Failed
      title={APPLY_STATE.failed}
      body={APPLY_STATE.failedBody}
      action={
        <button type="button" className="btn-secondary" onClick={onRetry}>
          {APPLY_STATE.retry}
        </button>
      }
    />
  )
}

/** 예시 화면: 모집 날짜가 아직 없으면 오늘을 기준으로 한 예시 날짜를 넣어 마감이 보이게 한다 */
function withSampleDates(current: CurrentRecruitment, today: string): CurrentRecruitment {
  if (current.applyEndAt) return current
  const { opensAt, deadline } = sampleStatus(recruitStatus(today), 'open', today)
  return { ...current, applyStartAt: `${opensAt}T00:00:00+09:00`, applyEndAt: `${deadline}T23:59:59+09:00` }
}

/**
 * 지원서 (/recruits/apply, P-RCT-03). 지원하기의 '지원서 작성하기'에서 온다. 2026-12-23 새 디자인.
 * 데이터는 API 명세(docs/api/openapi.yaml)의 공개 모집 API 를 그대로 쓴다 (data/types.ts):
 *  - RCT-001 현재 모집(rid · cohort · 기간 · tracks · canApply) → 지원할 수 있을 때만 양식
 *  - RCT-002 게시된 문항 (SHORT_TEXT · LONG_TEXT · SINGLE_CHOICE · MULTI_CHOICE · URL, trackOnly)
 *  - RCT-003 학번을 다 적으면 중복 지원 미리 확인
 *  - RCT-005 제출 (applicant · track · answers · privacyConsent · formVersion)
 * 화면: 세 단계(ApplyForm) → 제출 완료(ApplyDone). 모집 기간이 아니면 ApplyClosed.
 * - ?part=frontend 로 오면 지원 파트를 미리 골라 둔다.
 * - 개발 화면(DEV_SWITCH)에서는 왼쪽 아래 '개발' 상자로 모집 중 ↔ 모집 기간 아님을 오간다 (?preview=). 예시(APPLY_SAMPLE)면 맨 위에 예시라고 적는다.
 */
export function ApplyPage() {
  const [params] = useSearchParams()
  const today = useToday()
  const preview = readPreview(params.get('preview'), DEV_SWITCH)
  const cur = useCurrentRecruitment()
  const cohort = cur.data?.cohort ?? RECRUITING.current.generation
  usePageTitle(`${cohort}기 지원서`, PLACE_BY_ID.recruits.label)

  const open = preview === 'open' ? true : preview === 'closed' ? false : !!cur.data?.canApply
  let body: ReactNode
  if (preview === 'closed') body = <ApplyClosed reason="none" cohort={cohort} current={cur.data ?? null} />
  else if (cur.isPending) body = <Loading />
  else if (cur.isError) {
    const none = cur.error instanceof ApplyError && cur.error.code === 'NOT_FOUND'
    body = none ? <ApplyClosed reason="none" cohort={cohort} current={null} /> : <LoadFailed onRetry={() => void cur.refetch()} />
  } else if (open) {
    const sampleDates = APPLY_SAMPLE && !cur.data.applyEndAt
    body = (
      <>
        {APPLY_SAMPLE && (
          <p className={s.sample}>
            <span>{APPLY_TOP.sample} </span>
            {sampleDates && <span>{APPLY_TOP.sampleDates}</span>}
          </p>
        )}
        <ApplyBody current={sampleDates ? withSampleDates(cur.data, today) : cur.data} />
      </>
    )
  } else body = <ApplyClosed reason={closedReason(cur.data)} cohort={cohort} current={cur.data} />

  return (
    <>
      {DEV_SWITCH && <DevSwitch value={open ? 'open' : 'closed'} options={DEV_STATES} />}
      {body}
    </>
  )
}

function ApplyBody({ current }: { current: CurrentRecruitment }) {
  const form = useApplicationForm(current.rid)
  const [done, setDone] = useState<{ result: ApplicationResult; email: string; track: string } | null>(null)
  const [late, setLate] = useState(false)

  if (done) return <ApplyDone {...done} />
  if (late) return <ApplyClosed reason="late" cohort={current.cohort} current={current} />
  if (form.isPending) return <Loading />
  if (form.isError) {
    const preparing = form.error instanceof ApplyError && (form.error.code === 'FORM_NOT_PUBLISHED' || form.error.code === 'NOT_FOUND')
    return preparing ? <ApplyClosed reason="preparing" cohort={current.cohort} current={current} /> : <LoadFailed onRetry={() => void form.refetch()} />
  }
  return <ApplyForm current={current} form={form.data} onDone={(result, email, track) => setDone({ result, email, track })} onClosed={() => setLate(true)} />
}
