import { ADMIN_RECRUIT_LIVE, ADMIN_SAMPLE } from '../sample'
import { useResetExampleData } from '../data/useAdminData'
import { useConfirm, useToast } from '../ui'
import s from './shell.module.css'

/**
 * '예시 화면 · 예시 데이터' 표시 + '예시 데이터 처음으로'. 예시 화면(프로토타입을 끈 공개 배포)에서만 보인다 (sample.ts).
 * 모집만 실제 서버에 붙인 배포(ADMIN_RECRUIT_LIVE)에서는 모집 회차 · 지원폼 · 평가 기준은 예시가 아니라고 알린다 (프로토타입 보기에서도).
 * 처음으로: 이 탭에서 바꾼 모든 예시 데이터를 seed 로 되돌린다. 로그인은 그대로.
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
      title: '예시 데이터를 처음으로 되돌릴까요?',
      body: `이 탭에서 추가 · 수정 · 삭제한 내용이 모두 처음 상태로 돌아갑니다. ${ADMIN_RECRUIT_LIVE ? '실제 서버에 저장한 모집 내용과 ' : ''}로그인은 그대로 유지됩니다.`,
      confirmLabel: '처음으로',
    })
    if (!ok) return
    await reset()
    toast.success('예시 데이터를 처음 상태로 되돌렸습니다.')
  }
  return (
    <div className={s.sample}>
      <p className={s.sampleTag}>{ADMIN_RECRUIT_LIVE ? '모집은 실제 서버' : '예시 화면 · 예시 데이터'}</p>
      <p className={s.sampleText}>
        {ADMIN_RECRUIT_LIVE
          ? '모집 회차 · 지원폼 · 평가 기준은 실제 서버에 저장됩니다. 나머지 화면은 예시 데이터라 이 탭 안에서만 바뀝니다.'
          : '서버 없이 이 탭 안에서만 바뀝니다. 탭을 닫으면 처음으로 돌아갑니다.'}
      </p>
      <button type="button" className={s.sampleReset} onClick={() => void onReset()}>
        예시 데이터 처음으로
      </button>
    </div>
  )
}
