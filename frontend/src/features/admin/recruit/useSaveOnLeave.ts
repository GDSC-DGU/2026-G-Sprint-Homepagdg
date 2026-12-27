import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { useHoldOnExpiry } from '@/features/auth/authContext'

/**
 * 쓰던 내용이 있으면 다른 화면으로 가기 전에 저장한다 (지원서 상세의 내 의견: 묻지 않고 다음 지원자로 넘어가게).
 * save 가 false 를 돌려주면(잘못 적었거나 저장 실패) 그 자리에 남는다. 탭을 닫거나 새로고침할 때는 브라우저가 묻는다.
 */
export function useSaveOnLeave(dirty: boolean, save: () => Promise<boolean>) {
  useHoldOnExpiry(dirty)
  const allowed = useRef(false)
  const saving = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname)
  const latest = useRef(save)
  useEffect(() => {
    latest.current = save
  })

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  useEffect(() => {
    if (blocker.state !== 'blocked' || saving.current) return
    saving.current = true
    void latest.current().then((ok) => {
      saving.current = false
      if (ok) blocker.proceed()
      else blocker.reset()
    })
  }, [blocker])

  /** 저장하지 않고 옮겨도 될 때 먼저 부른다 (지원서를 삭제한 뒤) */
  return useCallback(() => {
    allowed.current = true
  }, [])
}
