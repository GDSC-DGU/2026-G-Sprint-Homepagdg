import { useId, useState } from 'react'
import { useReviewer } from '../auth/authContext'
import { useAction } from '../boards/useAction'
import { errorMessage, isAdminRepoError } from '../data/common/errors'
import { MEMO_MAX, type ApplicationDetail } from '../data/recruit/applications'
import { isMine } from '../data/recruit/review'
import { useAdminRepos } from '../data/useAdminData'
import { useToast } from '../ui'
import { useSaveOnLeave } from './useSaveOnLeave'

export type ReviewErrors = Partial<Record<'memo' | 'score', string>>

/** 내 의견 (API-RCT-018): 운영진마다 하나. 쓰던 것은 다른 지원자나 화면으로 넘어갈 때 저장한다 */
export function useReviewDraft(a: ApplicationDetail, refresh: () => Promise<unknown>) {
  const repos = useAdminRepos()
  const toast = useToast()
  const me = useReviewer()
  const mine = a.reviews.find((r) => isMine(r, me))
  const savedScore = mine?.manualScore == null ? '' : String(mine.manualScore)

  const [editing, setEditing] = useState(!mine)
  const [memo, setMemo] = useState(mine?.memo ?? '')
  const [score, setScore] = useState(savedScore)
  const [errors, setErrors] = useState<ReviewErrors>({})
  /** 의견 칸을 감싼 구역. 틀린 칸이나 제목으로 초점을 옮길 때 찾는다 */
  const boxId = useId()
  const focusIn = (selector: string) => requestAnimationFrame(() => document.getElementById(boxId)?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: selector === 'h2' }))

  const empty = !memo.trim() && !score.trim()
  const dirty = editing && !empty && (memo.trim() !== (mine?.memo ?? '') || score.trim() !== savedScore)

  const run = useAction(async () => {
    await repos.recruit.saveReview(a.aid, { memo: memo.trim(), manualScore: score.trim() === '' ? null : Number(score) })
    await refresh()
  })
  const showErrors = (found: ReviewErrors) => {
    setErrors(found)
    focusIn('[aria-invalid="true"]')
  }

  /** 저장했으면 true. 잘못 적었거나 실패하면 그 칸으로 가고 false */
  const save = async (): Promise<boolean> => {
    const n = Number(score)
    const found: ReviewErrors = {}
    if (empty) found.memo = '의견이나 점수를 입력해 주세요.'
    else if (memo.trim().length > MEMO_MAX) found.memo = `${MEMO_MAX.toLocaleString()}자 이내로 입력해 주세요.`
    if (score.trim() && !(Number.isInteger(n) && n >= 0 && n <= 100)) found.score = '0부터 100 사이의 숫자를 입력해 주세요.'
    if (Object.keys(found).length) {
      showErrors(found)
      return false
    }
    try {
      await run.run()
      setErrors({})
      return true
    } catch (e) {
      const f = isAdminRepoError(e) ? e.fields : undefined
      if (f?.memo || f?.manualScore) showErrors({ memo: f.memo, score: f.manualScore })
      else toast.error(errorMessage(e))
      return false
    }
  }

  const discard = useSaveOnLeave(dirty, async () => {
    const ok = await save()
    if (ok) toast.success(`${a.applicant.name}의 의견을 저장했습니다.`)
    return ok
  })

  return {
    mine,
    others: a.reviews.filter((r) => r !== mine),
    editing,
    memo,
    score,
    errors,
    boxId,
    saving: run.pending,
    setMemo: (v: string) => {
      setMemo(v)
      setErrors((e) => ({ ...e, memo: undefined }))
    },
    setScore: (v: string) => {
      setScore(v.replace(/\D/g, '').slice(0, 3))
      setErrors((e) => ({ ...e, score: undefined }))
    },
    edit: () => {
      setMemo(mine?.memo ?? '')
      setScore(savedScore)
      setEditing(true)
      focusIn('textarea')
    },
    submit: async () => {
      const had = !!mine
      if (!(await save())) return
      setEditing(false)
      toast.success(had ? '수정한 의견을 저장했습니다.' : '의견을 남겼습니다.')
      focusIn('h2')
    },
    /** 쓰던 의견을 저장하지 않고 떠난다 */
    discard,
  }
}
export type ReviewDraft = ReturnType<typeof useReviewDraft>
