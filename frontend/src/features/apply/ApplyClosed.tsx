import { Link } from 'react-router-dom'
import { SITE } from '@/config/site'
import { RECRUITING } from '@/content'
import { APPLY_BUTTONS, APPLY_CLOSED } from '@/content/apply'
import { RECRUIT_ACTIONS } from '@/content/recruits'
import { Notice } from '@/features/common/Notice'
import { fill } from '@/features/home/homeData'
import { koreanDate } from '@/lib/date'
import { endText, kstMoment, type ClosedReason } from './data/rules'
import type { CurrentRecruitment } from './data/types'

/** 지원할 수 없을 때 (모집 전 · 마감 · 폼 미게시 · 주소를 직접 열었을 때 · 작성하는 사이 마감) */
export function ApplyClosed({ reason, cohort, current }: { reason: ClosedReason; cohort: number; current: CurrentRecruitment | null }) {
  const text = APPLY_CLOSED[reason]
  const start = kstMoment(current?.applyStartAt)
  const end = endText(current?.applyEndAt)
  const vars = { gen: cohort, handle: SITE.links.instagramHandle, start: start ? koreanDate(start.ymd) : '', end }
  const lead = reason === 'late' && !end ? APPLY_CLOSED.late.leadNoEnd : text.lead
  return (
    <Notice
      title={text.title.map((t) => fill(t, vars))}
      lead={lead.map((t) => fill(t, vars))}
      actions={
        <>
          <a className="btn-primary" href={RECRUITING.current.channel} target="_blank" rel="noreferrer">
            {RECRUIT_ACTIONS.channel}
            <span className="visually-hidden"> (새 창)</span>
          </a>
          <Link className="btn-plain" to="/recruits">
            {APPLY_BUTTONS.toGuide}
          </Link>
        </>
      }
    />
  )
}
