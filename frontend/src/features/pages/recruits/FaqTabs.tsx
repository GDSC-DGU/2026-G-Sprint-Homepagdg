import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { RECRUIT_FAQ } from '@/content/recruits'
import type { Faq } from '@/domain/types'
import { Chips } from '@/features/common/Chips'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { faqGroupOf, faqIdFromHash, groupFaqs, type FaqGroupId } from './faqGroups'
import k from './faq.module.css'

const ORDER: readonly FaqGroupId[] = ['apply', 'activity']

/**
 * 자주 묻는 질문: 칩 두 개(지원 · 활동)와 하나씩 펼치는 목록.
 * - 질문마다 id="faq-<faq.json id>". 홈 · 검색이 /recruits#faq-who 처럼 바로 가리키므로 id 는 바꾸지 않는다. 그 주소로 오면 그 묶음을 열고 질문을 펼친다
 * - 넓은 화면은 첫 질문을 펼친 채로, 폰은 모두 접은 채로 시작한다
 */
export function FaqTabs({ faqs }: { faqs: readonly Faq[] }) {
  const { hash } = useLocation()
  const target = faqIdFromHash(hash)
  const phone = useMediaQuery('(max-width: 767px)')
  const groups = useMemo(() => groupFaqs(faqs), [faqs])
  const [tab, setTab] = useState<FaqGroupId>(target ? faqGroupOf(target) : 'apply')
  // undefined = 아직 누르지 않음 (넓은 화면이면 첫 질문이 펼쳐져 있다), null = 모두 접음
  const [picked, setPicked] = useState<string | null | undefined>(target ?? undefined)
  // 다른 질문을 가리키는 주소로 바뀌면 그 질문으로 (렌더 중에 맞추는 React 권장 방식)
  const [seen, setSeen] = useState(target)
  if (seen !== target) {
    setSeen(target)
    if (target) {
      setTab(faqGroupOf(target))
      setPicked(target)
    }
  }
  const list = groups[tab]
  const open = picked === undefined ? (phone ? null : list[0]?.id) : picked
  return (
    <div className={k.faq}>
      <Chips
        label="질문 묶음"
        options={ORDER.filter((g) => groups[g].length > 0).map((g) => ({ value: g, label: RECRUIT_FAQ.groups[g] }))}
        value={tab}
        onChange={(g) => {
          setTab(g)
          setPicked(undefined)
        }}
      />
      <ul className={k.list}>
        {list.map((f) => (
          <li key={f.id} id={`faq-${f.id}`} className={k.item}>
            <h3>
              <button type="button" id={`faq-q-${f.id}`} aria-expanded={open === f.id} aria-controls={`faq-a-${f.id}`} onClick={() => setPicked(open === f.id ? null : f.id)}>
                <span>{f.q}</span>
                <svg className={k.sign} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
                  <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </h3>
            <p id={`faq-a-${f.id}`} hidden={open !== f.id}>
              {f.a}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
