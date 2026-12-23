import { useSearchParams } from 'react-router-dom'
import k from './devSwitch.module.css'

/**
 * 개발 화면에서만 보이는 상자 (config/site.ts DEV_SWITCH: npm run dev 와 Vercel PR 미리보기).
 * 화면의 상태(모집 상태 · 로그인 상태)를 바꿔 본다. 날짜는 예시이고 실제 일정 · 데이터는 바꾸지 않는다 (?preview= 만).
 */
export function DevSwitch({ value, options }: { value: string; options: readonly { value: string; label: string }[] }) {
  const [, setParams] = useSearchParams()
  return (
    <label className={k.box}>
      <span className={k.tag}>개발</span>
      <span className="visually-hidden">화면에 보일 상태</span>
      <select className={k.select} value={value} onChange={(e) => setParams(e.target.value ? { preview: e.target.value } : {}, { replace: true, preventScrollReset: true })}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
