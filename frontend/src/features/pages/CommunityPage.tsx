import { PLACE_BY_ID } from '@/config/places'
import { ABOUT_END, ABOUT_TOP } from '@/content/about'
import { useAuth } from '@/features/auth/authContext'
import { CropPhoto, PhotoCaption } from '@/features/common/CropPhoto'
import { PageEnd } from '@/features/common/PageEnd'
import { usePageTitle } from '@/hooks/usePageTitle'
import { NowSection } from './community/NowSection'
import { RecordSection } from './community/RecordSection'
import s from './community/about.module.css'

/**
 * 소개 (/about, 2026-12-23 새 디자인).
 * 1 첫 화면: 한 문장 + 활동 사진 · 2 지금 기수와 일정(옅은 회색) · 3 숫자 셋과 지난 기수 · 4 마지막 권유(옅은 회색)
 * 로그인한 회원에게는 마지막 권유가 빠진다 (홈과 같다). 문구는 content/about.ts.
 * 안쪽 id 와 파일 이름은 예전 그대로 community (docs/GLOSSARY.md).
 */
export function CommunityPage() {
  usePageTitle(PLACE_BY_ID.community.label)
  const member = Boolean(useAuth().user)
  return (
    <>
      <div className={`container page-top ${s.top}`}>
        <h1 className="page-title">
          {ABOUT_TOP.title.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </h1>
        <p className="page-lead">
          {ABOUT_TOP.lead.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </p>
        <div className={s.stage}>
          <CropPhoto crop={ABOUT_TOP.photo} eager />
          <PhotoCaption photo={ABOUT_TOP.photo.photo} />
        </div>
      </div>
      <NowSection />
      <RecordSection />
      {!member && <PageEnd title={ABOUT_END.title} body={ABOUT_END.body} />}
    </>
  )
}
