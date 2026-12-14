import { VOICES, voices, type Voice } from '@/content/story'
import { StorySection } from '@/features/common'
import { QuoteMark } from '@/features/common/Glyphs'
import { isShowableVoice, voiceColumns, VOICE_LIMIT } from '@/features/home/homeData'
import s from './voices.module.css'

function VoiceCard({ v, index }: { v: Voice; index: number }) {
  // 1 · 5 · 9번째(넓은 화면의 대각선)는 먹색 카드 (4기 Organizer 2026-11-06: 회고가 너무 정적이다)
  const dark = index % 4 === 0
  return (
    <li role="listitem" className={s.item} style={{ order: index }} data-dark={dark || undefined}>
      <figure className={s.card}>
        <QuoteMark className={s.mark} />
        <blockquote className={s.quote}>
          {v.headline && <p className={s.headline}>{v.headline}</p>}
          <p className={s.body}>{v.quote}</p>
        </blockquote>
        <figcaption className={s.who}>
          <span className={s.name}>{v.name}</span>
          <span className={s.meta}>
            {v.generation !== undefined && (
              <>
                <span className="num">{v.generation}</span>기 ·{' '}
              </>
            )}
            {v.part} 파트
          </span>
        </figcaption>
      </figure>
    </li>
  )
}

/**
 * 멤버 회고 (지원하기 페이지, 주요 활동 다음). 11-16 홈 개편 때 홈에서 빼고 지원하기로 옮기기로 한 섹션 (2026-12-14 다시 넣음).
 * 지난 기수 멤버가 활동을 마치고 쓴 회고에서 본인 문장을 그대로 옮긴다 (content/story.ts voices, 기수 · 파트 표시).
 * 공개 동의가 기록된 회고만 싣고, 하나도 없으면 섹션째 그리지 않는다 (지어낸 후기 금지, docs/DESIGN.md 1 · 10장).
 * 넓은 화면: 세 줄기에 세 장씩, 가운데 줄기만 조금 내려 엇갈리게 (글 길이가 달라 카드 높이도 다르다). 대각선 세 장은 먹색.
 * 태블릿 · 폰: 한 줄로 옆으로 넘긴다 (읽는 순서는 1 → 9 그대로, li 의 order).
 */
export function Voices() {
  const all = voices.filter(isShowableVoice).slice(0, VOICE_LIMIT)
  if (all.length === 0) return null
  const cols = voiceColumns(all, 3)
  return (
    <StorySection id="reviews" tone="field" title={VOICES.title} sub={VOICES.sub}>
      {/* 태블릿 · 폰에서는 옆으로 넘기는 칸이라 키보드로도 닿게 tabIndex (axe scrollable-region-focusable) */}
      <div className={s.cols} role="list" aria-label={VOICES.title} tabIndex={0}>
        {cols.map((col, c) => (
          <ul key={c} className={s.col} role="presentation">
            {col.map(({ item, index }) => (
              <VoiceCard key={item.id} v={item} index={index} />
            ))}
          </ul>
        ))}
      </div>
    </StorySection>
  )
}
