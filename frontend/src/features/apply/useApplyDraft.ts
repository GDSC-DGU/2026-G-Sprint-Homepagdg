import { useCallback, useEffect, useRef, useState } from 'react'
import { loadDraft, savedAtText, saveDraft } from './data/rules'
import type { ApplyDraft, ApplyStep } from './data/types'

/** 입력을 멈추고 이만큼 지나면 저장한다 */
const SAVE_AFTER_MS = 800

/** at = 저장한 때를 읽는 글 ('14:08', '2월 23일 21:40') */
export type SaveState = { at: string } | 'failed' | null

const savedState = (iso: string): SaveState => ({ at: savedAtText(iso, new Date().toISOString()) })

/**
 * 쓰던 지원서와 자동 저장 (이 브라우저에만, 회차별). 입력을 멈춘 뒤 · 단계를 옮길 때 · 다른 앱으로 넘어갈 때 저장한다.
 * saved = 마지막으로 저장한 시각, 또는 저장하지 못함. resumed = 지난번에 쓴 내용을 불러왔는지.
 */
export function useApplyDraft(rid: string, blank: () => ApplyDraft) {
  const [first] = useState(() => {
    const d = loadDraft(rid)
    const resumed = !!(d.track || Object.values(d.applicant).some((v) => v.trim()) || Object.keys(d.answers).length)
    return { draft: resumed ? d : blank(), resumed }
  })
  const [draft, setDraft] = useState<ApplyDraft>(first.draft)
  const [step, setStep] = useState<ApplyStep>(first.resumed ? (first.draft.step ?? 1) : 1)
  const [saved, setSaved] = useState<SaveState>(() => (first.draft.savedAt ? savedState(first.draft.savedAt) : null))
  const latest = useRef({ draft, step })
  const waiting = useRef(false)
  useEffect(() => {
    latest.current = { draft, step }
  }, [draft, step])

  const save = useCallback(
    (next?: Partial<{ draft: ApplyDraft; step: ApplyStep }>) => {
      waiting.current = false
      const { draft: d, step: at } = { ...latest.current, ...next }
      const touched = Object.values(d.applicant).some((v) => v.trim()) || !!d.track || Object.keys(d.answers).length > 0
      const savedAt = new Date().toISOString()
      const ok = saveDraft(rid, { ...d, step: at, savedAt })
      if (touched) setSaved(ok ? savedState(savedAt) : 'failed')
      else setSaved(null)
      return ok
    },
    [rid],
  )

  // 입력이 멈추면 저장 (처음 불러온 상태는 다시 저장하지 않는다)
  const loaded = useRef(first.draft)
  useEffect(() => {
    if (draft === loaded.current) return
    waiting.current = true
    const t = setTimeout(() => save(), SAVE_AFTER_MS)
    return () => clearTimeout(t)
  }, [draft, save])

  // 다른 앱 · 탭으로 넘어가면 브라우저가 이 탭을 지울 수 있어 바로 저장한다
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden' && waiting.current) save()
    }
    document.addEventListener('visibilitychange', flush)
    return () => document.removeEventListener('visibilitychange', flush)
  }, [save])

  /** 제출했거나 모두 지울 때: 기다리던 저장을 취소하고 빈 상태로 */
  const reset = useCallback((next: ApplyDraft) => {
    waiting.current = false
    loaded.current = next
    latest.current = { draft: next, step: 1 }
    setDraft(next)
    setStep(1)
    setSaved(null)
  }, [])

  return { draft, setDraft, step, setStep, saved, save, reset, resumed: first.resumed }
}
