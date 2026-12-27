import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { SITE } from '@/config/site'
import { CHAPTER } from '@/content'
import { APPLY_DONE } from '@/content/apply'
import { RECRUIT_ACTIONS } from '@/content/recruits'
import { Notice } from '@/features/common/Notice'
import { StepList } from '@/features/common/StepList'
import { fill } from '@/features/home/homeData'
import type { ApplicationResult } from './data/types'
import { kstDateTime, trackLabel } from './data/rules'
import s from './applyDone.module.css'

/** 제출 완료 (API-RCT-005 201: aid · submittedAt). 접수 내용과, 이제 무엇을 기다리면 되는지 */
export function ApplyDone({ result, email, track }: { result: ApplicationResult; email: string; track: string }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  const { rows } = APPLY_DONE
  const receipt = [
    { k: rows.id, v: result.aid },
    { k: rows.at, v: kstDateTime(result.submittedAt) },
    { k: rows.part, v: trackLabel(track) },
    { k: rows.email, v: email },
  ]
  return (
    <Notice
      titleRef={title}
      title={APPLY_DONE.title}
      lead={APPLY_DONE.lead.map((t) => fill(t, { email }))}
      actions={
        <>
          <a className="btn-primary" href={SITE.links.instagram} target="_blank" rel="noreferrer">
            {RECRUIT_ACTIONS.channel}
            <span className="visually-hidden"> (새 창)</span>
          </a>
          <Link className="btn-plain" to="/">
            {APPLY_DONE.home}
          </Link>
        </>
      }
    >
      <div className={s.below}>
        <section aria-labelledby="receipt-title">
          <h2 id="receipt-title">{APPLY_DONE.receipt}</h2>
          <dl className={s.receipt}>
            {receipt.map((r) => (
              <div key={r.k}>
                <dt>{r.k}</dt>
                <dd>{r.v}</dd>
              </div>
            ))}
          </dl>
          <div className={s.notes}>
            {APPLY_DONE.notes.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <p>
              {APPLY_DONE.contact[0]} <a href={`mailto:${CHAPTER.email}`}>{CHAPTER.email}</a> {APPLY_DONE.contact[1]}
            </p>
          </div>
        </section>
        <section aria-labelledby="next-title">
          <h2 id="next-title">{APPLY_DONE.next}</h2>
          <StepList steps={APPLY_DONE.steps.map((x, i) => ({ ...x, state: i === 0 ? ('done' as const) : undefined }))} />
        </section>
      </div>
    </Notice>
  )
}
