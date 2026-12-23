import type { ReactNode } from 'react'
import { PAGE_PLANS, type PagePlan, type PagePlanId } from '@/config/pages'
import { PLACE_BY_ID } from '@/config/places'
import { SHOW_PLAN } from '@/config/site'
import { CONTENT_UPDATED_AT } from '@/content'
import { JoinStrip } from '@/features/common'
import { PageHero } from '@/features/pagehero/PageHero'
import { useToday } from '@/hooks/useToday'
import { DetourLink } from './community/Signage'
import { dateLabel } from './format'
import { NotFoundPage } from './NotFoundPage'
import { Section } from './PageParts'
import s from './pages.module.css'
import { usePageTitle } from '@/hooks/usePageTitle'

/** 팀 내부용 기획 메모. 외부 방문자에게는 보이지 않는다 (SHOW_PLAN: npm run dev 또는 VITE_SHOW_PLAN=true) */
function PlanNotes({ id, plan }: { id: PagePlanId; plan: PagePlan }) {
  return (
    <Section id={`${id}-plan`} title="팀 기획 메모" desc={`개발 화면에서만 보입니다. 와이어프레임 ${plan.wireframe}`} quiet>
      <div className={s.notes}>
        <h3>들어갈 기능</h3>
        <ul>
          {plan.features.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        {plan.open && (
          <>
            <h3>팀에서 정할 것</h3>
            <ul>
              {plan.open.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Section>
  )
}

/**
 * 준비 중 페이지 머리의 리드 (config/pages.ts 의 lead 대신).
 * 팀원 찾기는 이름 때문에 동아리 모집 페이지로 오는 사람이 있어서(2026-10 점검), 동아리 멤버를 뽑는 곳이 아니라는 말과
 * 지원 안내로 가는 길을 첫 화면에 둔다.
 */
const LEADS: Partial<Record<PagePlanId, ReactNode>> = {
  teams: (
    <>
      GDGoC DGU 멤버끼리 스터디, 프로젝트, 공모전을 같이할 팀원을 찾는 게시판입니다. 동아리 멤버를 뽑는 곳은 아닙니다.
      <DetourLink to={PLACE_BY_ID.recruits.path} place="recruits">
        동아리 지원은 지원 안내에서
      </DetourLink>
    </>
  ),
}

/**
 * 아직 열지 않은 페이지 (/teams).
 * 무엇이 될지 · 지금 상태 · 여는 시기(미정) · 먼저 알릴 곳만 적는다 (DESIGN 10장).
 * 지도에 건물이 있는 장소(팀원 찾기)는 짧게: 공사 중인 건물 머리 → JoinStrip 변형 하나('팀원 찾기는 준비하고 있습니다'
 * + 소식 받기 · 지원 안내 보기 | 열리면 생길 것 세 줄) → 꼬리말. 지금 상태 · 여는 시기 · 먼저 알릴 곳은 JoinStrip 한 줄이 말한다.
 */
export function PlannedPage({ id }: { id: PagePlanId }) {
  const today = useToday()
  const plan: PagePlan = PAGE_PLANS[id]
  usePageTitle(plan.title)
  const place = 'place' in plan ? plan.place : undefined
  const meta = (
    <>
      <span className={s.statusTag}>준비 중</span> <span className="num">{dateLabel(CONTENT_UPDATED_AT, null, today)}</span> 기준
    </>
  )

  // 지금 계획된 페이지는 모두 지도 장소(팀원 찾기). 관리자 화면(/admin)은 features/admin 이 따로 그린다
  if (!place) return <NotFoundPage />

  return (
    <div className={`container ${s.page}`}>
      {/* 이름 · 부제는 지도 장소(config/places.ts)와 같게: 메뉴 · 지도 이름표 · 이 페이지가 한 이름을 쓴다 */}
      <PageHero place={place} title={PLACE_BY_ID[place].label} lead={LEADS[id] ?? plan.lead} meta={meta} />

      {/* 개발 화면에서만: 팀 기획 메모 (JoinStrip 뒤에 두면 꼬리말 위에 흰 여백이 생겨 앞에 둔다) */}
      {SHOW_PLAN && <PlanNotes id={id} plan={plan} />}

      <JoinStrip variant={id === 'teams' ? 'teams' : 'default'} />
    </div>
  )
}
