import { useState } from 'react'
import { useAdminActor } from '../auth/authContext'
import { errorMessage, isAdminRepoError, useAdminRepos } from '../data'
import { MEMO_MAX, type ApplicationDetail } from '../data/recruit/applications'
import { Panel, TextArea, TextField, formatDateTimeLong, useToast } from '../ui'
import { useAction } from './hooks'
import { Button } from './badges'
import s from './recruit.module.css'

/**
 * 운영진 검토 (API-RCT-018): 운영진마다 메모 하나 · 운영진 점수(0~100, 선택). 본인 것만 고치고, 다른 운영진의 검토는 읽기만.
 * AI 점수와 따로 남는다. 결과를 정할 때 참고한다.
 */
export function ReviewPanel({ a }: { a: ApplicationDetail }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const actor = useAdminActor()
  const myId = actor.id
  const mine = a.reviews.find((r) => r.reviewerId === myId)
  const others = a.reviews.filter((r) => r.reviewerId !== myId)
  const [memo, setMemo] = useState(mine?.memo ?? '')
  const [score, setScore] = useState(mine?.manualScore == null ? '' : String(mine.manualScore))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useAction(() => repos.recruit.saveReview(a.aid, { memo, manualScore: score.trim() === '' ? null : Number(score) }))
  const changed = memo !== (mine?.memo ?? '') || score !== (mine?.manualScore == null ? '' : String(mine.manualScore))

  const submit = async () => {
    const n = score.trim() === '' ? null : Number(score)
    if (n !== null && !(Number.isInteger(n) && n >= 0 && n <= 100)) return setErrors({ manualScore: '운영진 점수는 0~100 사이 정수로 입력해 주세요.' })
    setErrors({})
    try {
      await save.run()
      toast.success('검토 메모를 저장했습니다.')
    } catch (e) {
      if (isAdminRepoError(e) && e.fields) setErrors(e.fields)
      toast.error(errorMessage(e))
    }
  }

  return (
    <Panel title="운영진 검토" description="운영진마다 메모 하나와 점수(선택)를 남깁니다. 본인 것만 고칠 수 있습니다.">
      {others.length > 0 && (
        <ul className={s.reviewList} aria-label="다른 운영진의 검토">
          {others.map((r) => (
            <li key={r.reviewerId} className={s.reviewItem}>
              <p className={s.inline}>
                <strong>{r.reviewerName}</strong>
                {r.manualScore !== null && (
                  <span>
                    · 점수 <span className="num">{r.manualScore}</span>
                  </span>
                )}
                <span className={s.sub}>{formatDateTimeLong(r.updatedAt)}</span>
              </p>
              {r.memo && <p className={s.answerText}>{r.memo}</p>}
            </li>
          ))}
        </ul>
      )}
      <form
        className={s.interviewForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <TextArea label="내 메모" rows={3} limit={MEMO_MAX} value={memo} error={errors.memo} placeholder="예: 협업 경험 설명이 구체적임" onChange={(e) => setMemo(e.target.value)} />
        <TextField
          label="내 점수"
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          className={s.maxField}
          value={score}
          error={errors.manualScore}
          help="0~100, 비우면 점수 없음"
          onChange={(e) => setScore(e.target.value)}
        />
        <div className={s.formActions}>
          <Button type="submit" busy={save.pending} disabledReason={save.pending ? undefined : !changed ? '바뀐 내용이 없습니다.' : undefined}>
            검토 저장
          </Button>
        </div>
      </form>
    </Panel>
  )
}
