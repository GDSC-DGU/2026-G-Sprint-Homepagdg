import { useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'
import { useHoldOnExpiry } from '@/features/auth/authContext'
import { useConfirm, type ConfirmText } from '../ui'

/** 저장하지 않고 떠날 때 묻는 말. editing: 이미 있는 것을 고치는 중 · 옆 판을 닫을 때는 '닫기' */
export function leaveConfirm(editing: boolean, how: '나가기' | '닫기' = '나가기'): ConfirmText {
  return {
    title: `저장하지 않고 ${how === '닫기' ? '닫을까요' : '나갈까요'}?`,
    body: `${editing ? '수정한' : '작성한'} 내용이 모두 사라집니다.`,
    confirmLabel: `저장하지 않고 ${how}`,
    cancelLabel: editing ? '계속 수정하기' : '계속 작성하기',
    tone: 'danger',
  }
}

/**
 * 작성 중인 내용이 있으면 떠나기 전에 묻는다 (공개 팀원 찾기 글쓰기와 같은 방식).
 * - [취소] · 메뉴 · 뒤로 가기 등 관리자 화면 안 이동: 라우터가 멈추고 '저장하지 않고 나갈까요?' 확인 팝업
 * - 탭 닫기 · 새로고침: 브라우저 기본 확인
 * - 작성 중에 로그인 1시간이 끝나도 이 화면에 남는다 (F-AUTH-001 규칙 6): 새 탭에서 다시 로그인하면 이어서 저장
 * 화면이 직접 옮길 때(게시 · 저장 성공)는 allow() 를 먼저 부른다 (묻지 않게).
 */
export function useLeaveGuard(dirty: boolean, editing: boolean) {
  useHoldOnExpiry(dirty)
  const confirm = useConfirm()
  const allowed = useRef(false)
  const asking = useRef(false)
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !allowed.current && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search))

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  useEffect(() => {
    if (blocker.state !== 'blocked' || asking.current) return
    asking.current = true
    void confirm(leaveConfirm(editing)).then((ok) => {
      asking.current = false
      if (ok) {
        allowed.current = true
        blocker.proceed()
      } else blocker.reset()
    })
  }, [blocker, confirm, editing])

  return {
    /** 화면이 직접 옮기기 전에: 이번 이동은 묻지 않는다 */
    allow: () => {
      allowed.current = true
    },
  }
}
