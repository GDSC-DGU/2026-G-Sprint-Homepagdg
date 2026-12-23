import { ADMIN_RECRUIT_LIVE, ADMIN_SAMPLE } from '../sample'
import { useResetExampleData } from '../data/useAdminData'
import { useConfirm, useToast } from '../ui'
import s from './shell.module.css'

/**
 * 예시 데이터라는 표시와 '예시 데이터 초기화'. 예시 화면(프로토타입을 끈 공개 배포)에서만 보인다 (sample.ts).
 * 모집만 실제 서버에 붙인 배포(ADMIN_RECRUIT_LIVE)에서는 모집 회차 · 지원폼 · 평가 기준은 예시가 아니라고 알린다 (프로토타입 보기에서도).
 * 초기화: 이 탭에서 바꾼 모든 예시 데이터를 seed 로 되돌린다. 로그인은 그대로.
 */
export function SampleData() {
  return ADMIN_SAMPLE || ADMIN_RECRUIT_LIVE ? <SampleBox /> : null
}

function SampleBox() {
  const confirm = useConfirm()
  const toast = useToast()
  const reset = useResetExampleData()
  const onReset = async () => {
    const ok = await confirm({
      title: '예시 데이터를 초기화할까요?',
      body: `이 탭에서 추가하거나 수정, 삭제한 내용이 모두 처음 상태로 돌아갑니다. ${ADMIN_RECRUIT_LIVE ? '실제 서버에 저장한 모집 내용과 ' : ''}로그인은 그대로 유지됩니다.`,
      confirmLabel: '초기화하기',
    })
    if (!ok) return
    await reset()
    toast.success('예시 데이터를 초기화했습니다.')
  }
  return (
    <div className={s.sample}>
      <p>{ADMIN_RECRUIT_LIVE ? '모집 회차, 지원서 질문, 평가 기준만 실제 서버에 저장됩니다. 나머지는 예시 데이터입니다.' : '예시 데이터입니다. 탭을 닫으면 처음 상태로 돌아갑니다.'}</p>
      <button type="button" onClick={() => void onReset()}>
        예시 데이터 초기화
      </button>
    </div>
  )
}
