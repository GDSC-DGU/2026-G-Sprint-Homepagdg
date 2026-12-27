import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PLACE_BY_ID } from '@/config/places'
import { DEV_SWITCH, SITE } from '@/config/site'
import { FAQS } from '@/content'
import { RECRUIT_ACTIONS, RECRUIT_FAQ } from '@/content/recruits'
import { PageEnd } from '@/features/common/PageEnd'
import { fill } from '@/features/home/homeData'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useRecruitStatus } from '@/hooks/useRecruitStatus'
import { useToday } from '@/hooks/useToday'
import { useHashScroll } from './community/useHashScroll'
import { Activities } from './recruits/Activities'
import { ApplyBar } from './recruits/ApplyBar'
import { DevSwitch } from './recruits/DevSwitch'
import { FaqTabs } from './recruits/FaqTabs'
import { Guide } from './recruits/Guide'
import { Parts } from './recruits/Parts'
import { Process } from './recruits/Process'
import { RecruitAction } from './recruits/RecruitAction'
import { RecruitHero } from './recruits/RecruitHero'
import { endContent, endText, heroText, recruitFaqs } from './recruits/status'
import { Values } from './recruits/Values'
import { formPlace, readSample, sampleStatus } from './recruits/view'
import { Voices } from './recruits/Voices'
import r from './recruits/recruits.module.css'

/** 개발 화면에서 바꿔 볼 모집 상태 */
const DEV_STATES = [
  { value: '', label: '실제 모집 상태' },
  { value: 'closed', label: '일정 미정' },
  { value: 'soon', label: '모집 시작 전 (예시)' },
  { value: 'open', label: '모집 중 (예시)' },
  { value: 'last', label: '마감하는 날 (예시)' },
  { value: 'ended', label: '마감한 뒤 (예시)' },
]

/**
 * 지원하기 (/recruits). 2026-12-23 새 디자인 (뼈대는 4기 FE 박정은 안).
 * 첫 화면 → 지원 안내 → 인재상 → 파트 → 활동 → 후기 → 모집 과정(모집 전이면 지난 모집 일정) → 자주 묻는 질문 → 마지막 권유.
 * 모집 상태(useRecruitStatus)에 따라 문구 · 버튼 · 구역이 바뀐다: recruits/status.ts. 모집 중에는 폰 아래에 고정 줄이 나온다.
 * 개발 화면(DEV_SWITCH)에서는 '개발' 상자로 모집 상태 다섯 가지를 예시 날짜로 바꿔 본다 (?preview=).
 */
export function RecruitsPage() {
  usePageTitle(PLACE_BY_ID.recruits.label)
  const today = useToday()
  const [params] = useSearchParams()
  const real = useRecruitStatus(today)
  const sample = readSample(params.get('preview'), DEV_SWITCH)
  const st = sample ? sampleStatus(real, sample, today) : real
  const place = formPlace(st, sample !== null)
  const hero = heroText(st, place)
  const end = endContent(st, place, SITE.links.instagramHandle)
  // 지금 활동하는 기수 = 가장 최근에 모집한 기수 (recruiting.json history)
  const last = st.lastGeneration ?? st.generation - 1
  const open = st.state === 'open'
  const top = useRef<HTMLAnchorElement>(null)
  const bottom = useRef<HTMLAnchorElement>(null)
  useHashScroll(true)

  return (
    <>
      <RecruitHero
        title={hero.title}
        lines={hero.lines}
        action={
          // 서버에 묻는 동안에는 자리만 잡아 둔다 (버튼이 바뀌며 화면이 움직이지 않게)
          <span className={r.action} data-wait={hero.state === 'checking' || undefined}>
            <RecruitAction ref={top} st={st} place={place} sample={sample !== null} />
          </span>
        }
      />
      <Guide st={st} place={place} />
      <Values />
      <Parts last={last} today={today} />
      <Activities last={last} today={today} />
      <Voices shown={open ? 1 : 2} />
      <Process st={st} steps={place === 'form' && st.state !== 'unscheduled'} />
      <section id="faq" className="band" aria-labelledby="faq-title">
        <div className="container">
          <div className="band-head">
            <h2 id="faq-title" className="band-title">
              {RECRUIT_FAQ.title}
            </h2>
          </div>
          <FaqTabs faqs={recruitFaqs(FAQS, st, place)} />
        </div>
      </section>
      {open && place !== 'none' && (
        <ApplyBar top={top} end={bottom} label={st.deadline ? fill(RECRUIT_ACTIONS.bar, { end: endText(st) }) : RECRUIT_ACTIONS.barNoDeadline}>
          <RecruitAction st={st} place={place} sample={sample !== null} />
        </ApplyBar>
      )}
      {DEV_SWITCH && <DevSwitch value={sample ?? ''} options={DEV_STATES} />}
      {/* 마지막 구역이 main 의 끝이어야 꼬리말과 한 면으로 이어진다 */}
      <PageEnd title={end.title} body={end.body} action={<RecruitAction ref={bottom} className={r.wide} st={st} place={place} sample={sample !== null} />} />
    </>
  )
}
