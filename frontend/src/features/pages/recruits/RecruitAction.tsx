import type { Ref } from 'react'
import { Link } from 'react-router-dom'
import { SITE } from '@/config/site'
import { APPLY_PATH, type RecruitStatus } from '@/content/recruitingStatus'
import { RECRUIT_ACTIONS } from '@/content/recruits'
import type { FormPlace } from './status'

/**
 * 지원하기 화면의 주 버튼 (첫 화면 · 마지막 권유 · 폰 아래 고정 줄이 같이 쓴다).
 *  - 모집 중, 사이트 안 지원서: '지원서 작성하기' → /recruits/apply (예시 화면이면 그 상태를 이어 간다)
 *  - 모집 중, 바깥 지원서: '지원서 작성하기' → 그 주소 (새 창)
 *  - 모집 중인데 갈 곳이 없으면 '인스타그램에서 공지 보기', 모집 중이 아니면 '인스타그램에서 소식 받기'
 */
export function RecruitAction({ st, place, sample = false, className = '', ref }: { st: RecruitStatus; place: FormPlace; sample?: boolean; className?: string; ref?: Ref<HTMLAnchorElement> }) {
  const cls = `btn-primary ${className}`
  if (st.state === 'open' && place === 'form')
    return (
      <Link ref={ref} className={cls} to={sample ? `${APPLY_PATH}?preview=open` : APPLY_PATH}>
        {RECRUIT_ACTIONS.apply}
      </Link>
    )
  const out = st.state === 'open' && place === 'outside'
  return (
    <a ref={ref} className={cls} href={out ? st.applyUrl : st.channelUrl} target="_blank" rel="noreferrer">
      {out ? RECRUIT_ACTIONS.apply : st.state === 'open' ? RECRUIT_ACTIONS.notice : RECRUIT_ACTIONS.channel}
      <span className="visually-hidden"> ({out ? '' : `${SITE.links.instagramHandle}, `}새 창)</span>
    </a>
  )
}
