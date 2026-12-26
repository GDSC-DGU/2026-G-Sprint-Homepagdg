import type { UseQueryResult } from '@tanstack/react-query'
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TEAMS_EXAMPLE, TEAMS_LIST, TEAMS_LOAD } from '@/content/teams'
import { Highlight } from '@/features/common/Highlight'
import { Failed, Notice } from '@/features/common/Notice'
import { fill } from '@/features/home/homeData'
import { excerpt } from '@/lib/text'
import { authorLabel, dueBadge, initials, lineOf, pageWindow, partsLabel, timeAgo } from './data/rules'
import { TEAMS_SAMPLE } from './data/teamsRepo'
import type { Author, ListQuery, RecruitStatus, TeamPost, Ymd } from './data/types'
import s from './teams.module.css'

/** 글로 갈 때 넘기는 것: 목록의 거르기 · 쪽(from), 목록에서 바로 왔는지(direct), 글 화면에 띄울 한 줄(flash) */
export interface FromList {
  from?: string
  direct?: boolean
  flash?: string
}

/** 화면 조각에 쓰는 선 그림 (24 격자, 글자색) */
const PATHS = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L21 21',
  x: 'M6 6l12 12M18 6L6 18',
  filter: 'M4 6h16M7 12h10M10 18h4',
  clip: 'M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.8 17a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6',
  doc: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
} as const

/** label 이 있으면 뜻이 있는 그림, 없으면 꾸밈 */
export function Icon({ name, size = 20, label }: { name: keyof typeof PATHS; size?: number; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={s.icon} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}

/** 마감까지 남은 날 배지 */
export function DueTag({ post: p, today, big = false }: { post: { endDate: Ymd; status: RecruitStatus }; today: Ymd; big?: boolean }) {
  const { label, tone } = dueBadge(p.endDate, p.status, today)
  return (
    <span className={s.tag} data-tone={tone} data-big={big || undefined}>
      {label}
    </span>
  )
}

/** 이름 동그라미 (이름 뒤 두 글자) */
export function Avatar({ author }: { author: Author }) {
  return (
    <span className={s.avatar} aria-hidden="true">
      {initials(author.name)}
    </span>
  )
}

/** 넓은 화면과 폰에서 다른 문구 */
export function Fit({ text, short }: { text: string; short: string }) {
  return (
    <>
      <span className={s.wide}>{text}</span>
      <span className={s.phone}>{short}</span>
    </>
  )
}

/** 예시 화면 안내 한 줄 (백엔드가 생기면 사라진다) */
export function SampleLine({ text, short = text }: { text: string; short?: string }) {
  if (!TEAMS_SAMPLE) return null
  return (
    <p className={s.sample}>
      <Fit text={text} short={short} />
    </p>
  )
}

/** 뒤로 가는 링크 + 예시 안내 (글 보기 위) */
export function BackLink({ to, children, onClick }: { to: string; children: ReactNode; onClick?: (e: MouseEvent) => void }) {
  return (
    <Link className={s.back} to={to} onClick={onClick}>
      <Icon name="left" />
      {children}
    </Link>
  )
}
export function PostTop({ children }: { children: ReactNode }) {
  return (
    <div className={s.topRow}>
      {children}
      <SampleLine text={TEAMS_EXAMPLE.post} short={TEAMS_EXAMPLE.postShort} />
    </div>
  )
}

interface RowProps {
  posts: readonly TeamPost[]
  from: string
  today: Ymd
  now: number
  /** 찾는 말 (소문자) */
  words?: readonly string[]
  sort?: ListQuery['sort']
  /** 글 보기 아래 '모집 중인 다른 글': 넓은 화면에서 작성자 칸을 뺀다 */
  brief?: boolean
}

/**
 * 글 줄 목록. 줄 전체가 링크다.
 * 넓은 화면: 배지 | 제목 · 본문 한 줄 · 분류와 조건 | 작성자 · 시각과 댓글. 폰: 배지와 분류 | 작성자와 시각 → 제목 → 본문 한 줄 → 조건과 댓글.
 */
export function PostRows({ posts, from, today, now, words = [], sort, brief = false }: RowProps) {
  const room = window.innerWidth < 768 ? 16 : 40
  return (
    <ul className={s.rows} data-brief={brief || undefined}>
      {posts.map((p) => {
        const ago = timeAgo(p.createdAt, now)
        const tail = sort === 'views' ? fill(TEAMS_LIST.views, { n: p.views }) : fill(TEAMS_LIST.comments, { n: p.commentCount })
        const clip = p.attachments.length > 0 && <Icon name="clip" size={18} label={TEAMS_LIST.clip} />
        return (
          <li key={p.id}>
            <Link to={`/teams/${p.id}`} state={{ from, direct: !brief } satisfies FromList} className={s.row} data-closed={p.status === '마감' || undefined}>
              <span className={s.rowTag}>
                <DueTag post={p} today={today} />
                <span className={s.phone}>{p.category}</span>
              </span>
              <span className={s.rowTitle}>
                <Highlight text={p.title} words={words} />
                {clip && <span className={s.wide}>{clip}</span>}
              </span>
              <span className={s.rowLine}>
                <Highlight text={excerpt(lineOf(p.content, words), words, room)} words={words} />
              </span>
              <span className={s.rowMeta}>
                <span className={s.wide}>{p.category}</span>
                <span>{partsLabel(p.parts)}</span>
                {p.headcount && <span>{fill(TEAMS_LIST.people, { n: p.headcount })}</span>}
                <span className={s.phone}>{tail}</span>
              </span>
              <span className={s.rowSide}>
                <span className={s.wide}>
                  <b>
                    <Highlight text={authorLabel(p.author)} words={words} />
                  </b>
                  <span>{ago}</span>
                  <span>{tail}</span>
                </span>
                <span className={s.phone}>
                  {clip}
                  <span>
                    {p.author.name}, {ago}
                  </span>
                </span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export interface LoadText {
  loading: string
  failed: { title: string; body: string; retry: string }
  offline: { title: string; body: string }
}

/**
 * 글을 아직 못 받았을 때: 불러오는 중(0.3초 안에 끝나면 보이지 않는다) · 인터넷 끊김 · 불러오지 못함.
 * lines 는 자리만 보여 줄 줄 수, text 는 문구 (소식 화면은 제 문구를 넣는다)
 */
export function LoadState({ query: q, lines = 5, text = TEAMS_LOAD }: { query: Pick<UseQueryResult, 'isError' | 'fetchStatus' | 'refetch'>; lines?: number; text?: LoadText }) {
  if (q.isError)
    return (
      <Failed
        title={text.failed.title}
        body={text.failed.body}
        action={
          <button type="button" className="btn-secondary" onClick={() => void q.refetch()}>
            {text.failed.retry}
          </button>
        }
      />
    )
  if (q.fetchStatus === 'paused') return <Failed title={text.offline.title} body={text.offline.body} />
  return (
    <div className={s.loading}>
      <p className="visually-hidden" role="status">
        {text.loading}
      </p>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      ))}
    </div>
  )
}

/** 쪽 번호: 이전 · 숫자 다섯 · 다음 */
export function Pagination({ page, pageCount, onPage }: { page: number; pageCount: number; onPage: (n: number) => void }) {
  if (pageCount <= 1) return null
  return (
    <nav className={s.pager} aria-label={TEAMS_LIST.pages}>
      <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label={TEAMS_LIST.prev}>
        <Icon name="left" />
      </button>
      {pageWindow(page, pageCount).map((n) => (
        <button key={n} type="button" onClick={() => onPage(n)} aria-current={n === page ? 'page' : undefined}>
          {n}
          <span className="visually-hidden">{TEAMS_LIST.page}</span>
        </button>
      ))}
      <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pageCount} aria-label={TEAMS_LIST.next}>
        <Icon name="right" />
      </button>
    </nav>
  )
}

/** 일이 끝났거나 할 수 없을 때: 게시함 · 삭제함 · 없는 글 · 작성자가 아님. 바뀐 화면을 읽도록 제목으로 초점을 옮긴다 */
export function EndNotice({ title, body, children }: { title: readonly string[]; body: readonly string[]; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    ref.current?.focus({ preventScroll: true })
  }, [])
  return <Notice short titleRef={ref} title={title} lead={body} actions={children} />
}
