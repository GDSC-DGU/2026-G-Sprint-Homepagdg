import { useId, useState } from 'react'
import { useAction } from '../boards/useAction'
import { useNow } from '../dashboard/useNow'
import { errorMessage } from '../data/common/errors'
import { splitGuide } from '../data/recruit/criteriaGuide'
import { MEMO_MAX, RESULT_LABEL, STAGE_LABEL, type ApplicationDetail, type Stage, type StageResult } from '../data/recruit/applications'
import type { RoundCriteria } from '../data/recruit/rounds'
import { useAdminRepos } from '../data/useAdminData'
import { Button, ButtonLink, TextArea, directionParticle, formatClock, formatDateTimeLong, formatWhen, useConfirm, useToast } from '../ui'
import { IconChevron, IconLock } from '../ui/icons'
import { ResultPick } from './ResultPick'
import { useAdmins } from './useAdmins'
import type { ReviewDraft } from './useReviewDraft'
import s from './applicants.module.css'

interface Next {
  stage: Stage
  /** 이 지원자를 뺀 미정 수 */
  left: number
  /** 이 지원자도 미정인지 */
  mine: boolean
  allLocked: boolean
  onNext: (() => void) | null
  listHref: string
}

/**
 * 심사 판 (지원서 상세 오른쪽): 내 의견 → 결과 → 면접 일정과 결과(서류 합격자) → 다른 운영진 의견과 AI 점수 → 다음 미정 지원자.
 * 다른 사람의 의견과 AI 점수는 내 의견을 남기기 전에는 접어 둔다 (먼저 본 점수에 끌려가지 않게). 결과는 누르면 바로 저장된다.
 */
export function ReviewDesk({ a, review, criteria, refresh, onSchedule, onEmail, onResend, next }: { a: ApplicationDetail; review: ReviewDraft; criteria: RoundCriteria | null; refresh: () => Promise<unknown>; onSchedule: () => void; onEmail: () => void; onResend: (stage: Stage) => void; next: Next | null | undefined }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const admins = useAdmins()
  const iv = a.stages.INTERVIEW
  const [picking, setPicking] = useState<{ stage: Stage; result: StageResult } | null>(null)

  const save = async (stage: Stage, result: StageResult) => {
    setPicking({ stage, result })
    try {
      const r = await repos.recruit.changeResults(a.rid, stage, [{ aid: a.aid, result }])
      await refresh()
      return r.updated.length > 0
    } finally {
      setPicking(null)
    }
  }
  const pick = async (stage: Stage, result: StageResult) => {
    const before = a.stages[stage].result
    const to = `${RESULT_LABEL[result]}${directionParticle(RESULT_LABEL[result])}`
    const booked = stage === 'DOCUMENT' && result !== 'PASS' && !!iv.interviewAt
    if (booked) {
      const ok = await confirm({ title: '면접 일정도 함께 삭제할까요?', body: '서류 합격을 취소하면 면접 일정과 결과도 함께 삭제됩니다.', confirmLabel: `${to} 바꾸고 일정 삭제하기`, tone: 'danger' })
      if (!ok) return
    }
    try {
      if (!(await save(stage, result))) return toast.info('결과를 바꾸지 못했습니다. 새로고침한 뒤 다시 확인해 주세요.')
      const undo = { label: '되돌리기', onClick: () => void save(stage, before).catch((e: unknown) => toast.error(errorMessage(e))) }
      toast.success(`${STAGE_LABEL[stage]} 결과를 ${to} 바꿨습니다.`, booked ? undefined : undo)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const locked = (stage: Stage): string | null => {
    if (a.stages[stage].resultFixed) return '결과 메일을 보내 바꿀 수 없습니다.'
    if (a.registered) return '회원으로 등록해 바꿀 수 없습니다. 등록을 취소하려면 사용자 화면에서 비활성화해 주세요.'
    if (a.locks[stage].locked) return '확정한 결과입니다. 바꾸려면 지원자 목록에서 확정을 해제해 주세요.'
    return stage === 'INTERVIEW' && !a.locks.DOCUMENT.locked ? '서류 결과를 확정한 뒤 정할 수 있습니다.' : null
  }
  const result = (stage: Stage) => {
    const why = locked(stage)
    const label = `${STAGE_LABEL[stage]} 결과`
    return (
      <>
        <h2>{label}</h2>
        <ResultPick label={label} value={picking?.stage === stage ? picking.result : a.stages[stage].result} busy={!!picking} locked={!!why} onPick={(r) => void pick(stage, r)} />
        {why && (
          <p className={s.lockNote}>
            <IconLock />
            {why}
          </p>
        )}
        {a.stages[stage].mailStatus === 'FAILED' && (
          <div className={s.mailFail}>
            <p>결과 메일을 보내지 못했습니다.</p>
            <span>
              <Button variant="secondary" size="xs" onClick={onEmail}>
                이메일 수정하기
              </Button>
              <Button variant="secondary" size="xs" onClick={() => (a.locks[stage].locked ? onResend(stage) : toast.info('결과를 확정해야 메일을 보낼 수 있습니다.'))}>
                다시 보내기
              </Button>
            </span>
          </div>
        )}
      </>
    )
  }

  const end = iv.interviewAt && iv.durationMin ? new Date(Date.parse(iv.interviewAt) + iv.durationMin * 60_000).toISOString() : null
  return (
    <aside className={s.desk} aria-label="심사">
      <div className={s.deskBody}>
        <MyReview review={review} criteria={criteria} />
        <section>{result('DOCUMENT')}</section>
        {a.stages.DOCUMENT.result === 'PASS' && (
          <>
            <section>
              <div className={s.deskHead}>
                <h2>면접 일정</h2>
                {iv.mailStatus !== 'SENT' && (
                  <Button variant="secondary" size="xs" onClick={onSchedule}>
                    {iv.interviewAt ? '일정 수정' : '일정 정하기'}
                  </Button>
                )}
              </div>
              {iv.interviewAt ? (
                <>
                  <p>
                    <b>
                      {formatDateTimeLong(iv.interviewAt)}
                      {end && `~${formatClock(end)}`}
                    </b>
                  </p>
                  <p className={s.quiet}>{[iv.location, iv.interviewers.length > 0 && `면접관 ${iv.interviewers.map(admins.nameOf).join(', ')}`].filter(Boolean).join(', ')}</p>
                </>
              ) : (
                <p className={s.quiet}>아직 면접 일정이 없습니다.</p>
              )}
            </section>
            <section>{result('INTERVIEW')}</section>
          </>
        )}
        <Reference key={review.mine ? 'mine' : 'none'} a={a} review={review} refresh={refresh} />
      </div>
      {next && (
        <div className={s.deskFoot}>
          <p>
            {next.left
              ? `${STAGE_LABEL[next.stage]} 결과가 미정인 지원자가 ${next.left}명 더 있습니다.`
              : next.mine
                ? '마지막 미정 지원자입니다.'
                : next.allLocked
                  ? '모든 결과를 확정했습니다.'
                  : `모든 ${STAGE_LABEL[next.stage]} 결과를 정했습니다.`}
          </p>
          {next.onNext ? (
            <Button size="lg" block onClick={next.onNext}>
              다음 미정 지원자 보기
            </Button>
          ) : (
            <ButtonLink size="lg" block to={next.listHref}>
              {next.mine || next.allLocked ? '지원자 목록 보기' : `${STAGE_LABEL[next.stage]} 결과 확정하러 가기`}
            </ButtonLink>
          )}
        </div>
      )}
    </aside>
  )
}

function MyReview({ review, criteria }: { review: ReviewDraft; criteria: RoundCriteria | null }) {
  const id = useId()
  const [guide, setGuide] = useState(false)
  const { mine, editing, errors } = review
  return (
    <section id={review.boxId}>
      <div className={s.deskHead}>
        <h2 tabIndex={-1}>내 의견</h2>
        {!editing && (
          <Button variant="secondary" size="xs" onClick={review.edit}>
            내 의견 수정하기
          </Button>
        )}
      </div>
      {!editing && mine ? (
        <p className={s.memo}>
          <span>{mine.memo || '의견 없이 점수만 남겼습니다.'}</span>
          {mine.manualScore !== null && <b>{mine.manualScore}점</b>}
        </p>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void review.submit()
          }}
        >
          <div className={s.memoBox}>
            <TextArea label="내 의견" hideLabel rows={2} limit={MEMO_MAX} value={review.memo} error={errors.memo} help="넘어갈 때 자동으로 저장됩니다." placeholder="예: 협업 경험 설명이 구체적임" onChange={(e) => review.setMemo(e.target.value)} />
          </div>
          <div className={s.scoreRow}>
            <label htmlFor={`${id}-score`}>
              점수 <span>(선택)</span>
            </label>
            <input id={`${id}-score`} inputMode="numeric" autoComplete="off" placeholder="0~100" value={review.score} aria-invalid={errors.score ? true : undefined} aria-describedby={errors.score ? `${id}-score-error` : undefined} onChange={(e) => review.setScore(e.target.value)} />
            {!!criteria?.items.length && (
              <button type="button" className={s.fold} aria-expanded={guide} aria-controls={guide ? `${id}-guide` : undefined} onClick={() => setGuide(!guide)}>
                평가 기준 보기
                <IconChevron dir={guide ? 'up' : 'down'} />
              </button>
            )}
          </div>
          {errors.score && (
            <p id={`${id}-score-error`} className={s.error}>
              {errors.score}
            </p>
          )}
          {guide && (
            <dl id={`${id}-guide`} className={s.guide}>
              {criteria!.items.map((it) => (
                <div key={it.itemId}>
                  <dt>
                    {it.name}
                    <span>{it.weight}점</span>
                  </dt>
                  <dd>높은 점수: {splitGuide(it.guide).high}</dd>
                </div>
              ))}
            </dl>
          )}
          <Button type="submit" variant="secondary" block busy={review.saving}>
            {mine ? '수정한 의견 저장하기' : '의견 남기기'}
          </Button>
        </form>
      )}
    </section>
  )
}

/** 다른 운영진 의견과 AI 참고 점수 */
function Reference({ a, review, refresh }: { a: ApplicationDetail; review: ReviewDraft; refresh: () => Promise<unknown> }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const now = useNow()
  const [seen, setSeen] = useState(false)
  const [items, setItems] = useState(false)
  const rescore = useAction(async () => {
    await repos.recruit.rescoreApplication(a.aid)
    await refresh()
  })
  const { others } = review
  const sc = a.scoring

  if (!review.mine && !seen)
    return (
      <section className={s.shut}>
        <div>
          <h2>{others.length ? `다른 운영진 의견 ${others.length}개와 ` : ''}AI 참고 점수</h2>
          <p className={s.quiet}>의견을 남기면 자동으로 펼쳐집니다.</p>
        </div>
        <button type="button" className={s.fold} aria-expanded="false" onClick={() => setSeen(true)}>
          먼저 보기
        </button>
      </section>
    )

  const working = sc.status === 'PENDING' || sc.status === 'RUNNING'
  const old = sc.status === 'DONE' && sc.criteriaVersion !== null && sc.criteriaVersion !== a.criteriaVersion
  const again = !a.locks.DOCUMENT.locked && a.criteriaVersion > 0 && !working && (
    <Button
      variant="secondary"
      size="xs"
      busy={rescore.pending}
      onClick={() =>
        void rescore.run().then(
          () => toast.success('다시 채점하고 있습니다. 결과는 바뀌지 않습니다.'),
          (e: unknown) => toast.error(errorMessage(e)),
        )
      }
    >
      다시 채점하기
    </Button>
  )
  return (
    <section>
      <h2 className={s.small}>다른 운영진 의견</h2>
      {others.length === 0 && <p className={s.quiet}>아직 다른 운영진 의견이 없습니다.</p>}
      <ul className={s.reviews}>
        {others.map((r) => (
          <li key={r.reviewerId ?? r.reviewerName}>
            <p>
              <b>{r.reviewerName}</b> <span className={s.quiet}>{formatWhen(r.updatedAt, now)}</span>
              {r.manualScore !== null && <b>{r.manualScore}점</b>}
            </p>
            {r.memo && <p>{r.memo}</p>}
          </li>
        ))}
      </ul>
      <div className={s.aiHead}>
        <h2>AI 참고 점수</h2>
        <b>{sc.status === 'DONE' && sc.totalScore !== null ? `${sc.totalScore}점` : working ? '채점 중' : '채점 실패'}</b>
        {sc.status === 'DONE' ? (
          <button type="button" className={s.fold} aria-expanded={items} onClick={() => setItems(!items)}>
            {items ? '접기' : '항목별 점수 보기'}
            <IconChevron dir={items ? 'up' : 'down'} />
          </button>
        ) : (
          again
        )}
      </div>
      {working && <p className={s.quiet}>점수가 없어도 결과를 정할 수 있습니다.</p>}
      {sc.status === 'FAILED' && <p className={s.quiet}>{sc.failReason ? `${sc.failReason} ` : ''}점수가 없어도 결과를 정할 수 있습니다.</p>}
      {old && <p className={s.quiet}>평가 기준을 바꾸기 전에 채점한 점수입니다.</p>}
      {sc.status === 'DONE' && sc.instructionIgnored && <p className={s.aiNote}>답변에 AI에게 점수를 요구하는 문장이 있어 따르지 않고 채점했습니다. 답변을 직접 확인해 주세요.</p>}
      {items && sc.status === 'DONE' && (
        <>
          <dl className={s.scores}>
            {sc.items.map((it) => (
              <div key={it.itemId}>
                <dt>
                  {it.name}
                  <span>
                    <b>{it.score}</b> / {it.weight}
                  </span>
                </dt>
                <dd>{it.reason}</dd>
              </div>
            ))}
          </dl>
          <div className={s.scoredAt}>
            {sc.scoredAt && <p className={s.quiet}>{formatWhen(sc.scoredAt, now)}에 채점했습니다.</p>}
            {again}
          </div>
        </>
      )}
    </section>
  )
}
