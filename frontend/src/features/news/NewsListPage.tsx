import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EVENTS, GENERATIONS } from '@/content'
import { NEWS_EMPTY, NEWS_LIST, NEWS_LOAD, NEWS_NEXT, NEWS_TOP } from '@/content/news'
import { useSchedule } from '@/data/queries'
import { Chips } from '@/features/common/Chips'
import { Chevron } from '@/features/common/Glyphs'
import { Empty } from '@/features/common/Notice'
import { fill } from '@/features/home/homeData'
import { LoadState } from '@/features/teams/parts'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useToday } from '@/hooks/useToday'
import { koreanSpan } from '@/lib/date'
import { keepHyphenated } from '@/lib/text'
import { useNews } from './data/newsRepo'
import { categoriesOf, categoryOf, dayInMonth, firstLine, MONTHS_SHOWN, newsSections, nextDay, NOTICES_SHOWN, postedLabel, type NextDay } from './data/rules'
import type { NewsCategory, NewsPost } from './data/types'
import s from './news.module.css'

const CURRENT = GENERATIONS.find((g) => g.current)?.n ?? GENERATIONS[GENERATIONS.length - 1].n
const CATEGORY = 'cat'

/** 글로 갈 때 넘기는 것: 고른 분류(from), 목록에서 바로 왔는지(direct) */
export interface FromNews {
  from?: string
  direct?: boolean
}

/**
 * 소식 (/news, 2026-12-23 새 디자인).
 * 가장 가까운 일정 하나(옅은 회색) → 분류 칩 → 공지 · 다가오는 세션과 행사 · 다른 소식 · 지난 세션과 행사(달마다).
 * 글은 운영진이 관리자 페이지에서 쓴다. 고른 분류는 주소(?cat=)에 남는다.
 */
export function NewsListPage() {
  usePageTitle(NEWS_TOP.title)
  const today = useToday()
  const news = useNews()
  const events = useSchedule().data ?? EVENTS
  // 소식을 받기 전에는 일정이 바뀌어 보이지 않게 기다린다. 받지 못하면 동아리 일정만으로 보여 준다
  const next = news.data || news.isError ? nextDay(events, news.data ?? [], today) : null
  return (
    <>
      <div className={`container page-top ${s.top}`}>
        <h1 className="page-title">{NEWS_TOP.title}</h1>
        <p className="page-lead">{NEWS_TOP.lead}</p>
      </div>
      {next && <Next day={next} />}
      <div className={`container ${s.board}`}>
        {news.data ? (
          <Board posts={news.data} today={today} />
        ) : (
          <div className={s.list}>
            <LoadState query={news} text={NEWS_LOAD} />
          </div>
        )}
      </div>
    </>
  )
}

function Next({ day }: { day: NextDay }) {
  return (
    <section className={`band soft ${s.next}`} aria-labelledby="next-title">
      <div className="container">
        <h2 id="next-title" className="band-title">
          {NEWS_NEXT.title}
        </h2>
        <p className={`band-title ${s.nextWhen}`}>{day.when}</p>
        <p className={s.nextName}>{day.postId ? <Link to={`/news/${day.postId}`}>{keepHyphenated(day.title)}</Link> : keepHyphenated(day.title)}</p>
        {day.note && <p className={s.nextNote}>{day.note}</p>}
        <Link className="btn-secondary" to="/about#upcoming">
          {fill(NEWS_NEXT.schedule, { gen: CURRENT })}
        </Link>
      </div>
    </section>
  )
}

function Board({ posts, today }: { posts: readonly NewsPost[]; today: string }) {
  const [params, setParams] = useSearchParams()
  const [months, setMonths] = useState(MONTHS_SHOWN)
  const ref = useRef<HTMLDivElement>(null)
  const category = categoryOf(params.get(CATEGORY))
  /** 목록이 바뀐 뒤 초점을 옮길 자리 (누른 버튼이 사라지므로). 주소는 조금 늦게 바뀌어, 고른 분류가 될 때까지 기다린다 */
  const focusTo = useRef<{ selector: string; category: NewsCategory | null } | null>(null)
  useEffect(() => {
    if (!focusTo.current || focusTo.current.category !== category) return
    ref.current?.querySelector<HTMLElement>(focusTo.current.selector)?.focus()
    focusTo.current = null
  })

  const pick = (next: NewsCategory | null, focus = false) => {
    setMonths(MONTHS_SHOWN)
    if (focus) focusTo.current = { selector: '[aria-pressed="true"]', category: next }
    setParams(next ? { [CATEGORY]: next } : {}, { replace: true, preventScrollReset: true })
  }

  const { notices, soon, others, past } = newsSections(posts, category, today)
  const kinds = categoriesOf(posts)
  const kind = category ?? NEWS_LIST.events
  const from = category ? `?${CATEGORY}=${category}` : ''
  const shownNotices = category ? notices : notices.slice(0, NOTICES_SHOWN)
  const hidden = past[months]
  const empty = notices.length + soon.length + others.length + past.length === 0

  return (
    <div ref={ref}>
      {(kinds.length > 1 || category) && (
        <div className={s.chips}>
          <Chips
            label={NEWS_LIST.category}
            scroll
            options={[{ value: 'all', label: NEWS_LIST.all }, ...[...new Set([...kinds, ...(category ? [category] : [])])].map((c) => ({ value: c, label: c }))]}
            value={category ?? 'all'}
            onChange={(v) => pick(v === 'all' ? null : (v as NewsCategory))}
          />
        </div>
      )}

      {empty && (
        <div className={s.list}>
          <Empty
            title={category ? fill(NEWS_EMPTY.one, { kind: category }) : NEWS_EMPTY.all}
            body={NEWS_EMPTY.body}
            action={
              category && (
                <button type="button" className="btn-secondary" onClick={() => pick(null, true)}>
                  {NEWS_EMPTY.back}
                </button>
              )
            }
          />
        </div>
      )}

      {notices.length > 0 && (
        <Group title={NEWS_LIST.notices}>
          <ul className={s.rows}>
            {shownNotices.map((p) => (
              <Row key={p.id} post={p} from={from} foot={postedLabel(p, today)} />
            ))}
          </ul>
          {shownNotices.length < notices.length && (
            <button type="button" className={`btn-plain ${s.allNotices}`} onClick={() => pick('공지', true)}>
              {fill(NEWS_LIST.allNotices, { n: notices.length })}
            </button>
          )}
        </Group>
      )}
      {soon.length > 0 && (
        <Group title={fill(NEWS_LIST.soon, { kind })}>
          <ul className={s.rows}>
            {soon.map((p) => (
              <Row key={p.id} post={p} from={from} day={koreanSpan(p.startDate, p.endDate ?? undefined)} strong />
            ))}
          </ul>
        </Group>
      )}
      {others.length > 0 && (
        <Group title={category ?? NEWS_LIST.others}>
          <ul className={s.rows}>
            {others.map((p) => (
              <Row key={p.id} post={p} from={from} day={postedLabel(p, today)} />
            ))}
          </ul>
        </Group>
      )}
      {past.length > 0 && (
        <Group title={fill(NEWS_LIST.past, { kind })}>
          {past.slice(0, months).map((m) => (
            <section key={m.key} className={s.month} aria-label={m.label}>
              <h3>{m.label}</h3>
              <ul className={s.rows}>
                {m.posts.map((p) => (
                  <Row key={p.id} post={p} from={from} day={dayInMonth(p)} />
                ))}
              </ul>
            </section>
          ))}
          {hidden && (
            <div className="band-more">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  focusTo.current = { selector: `[data-post="${hidden.posts[0].id}"]`, category }
                  setMonths((n) => n + 1)
                }}
              >
                {fill(NEWS_LIST.more, { month: hidden.label })}
              </button>
            </div>
          )}
        </Group>
      )}
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={s.group}>
      <h2 className="band-title">{title}</h2>
      <div className={s.list}>{children}</div>
    </section>
  )
}

/** 글 한 줄. 줄 전체가 링크다. 넓은 화면: 날짜 | 제목과 본문 첫 줄. 공지는 날짜 칸 없이 아래에 게시일 */
function Row({ post, from, day, strong = false, foot }: { post: NewsPost; from: string; day?: string; strong?: boolean; foot?: string }) {
  return (
    <li>
      <Link className={s.row} to={`/news/${post.id}`} state={{ from, direct: true } satisfies FromNews} data-post={post.id}>
        {day && (
          <span className={s.day} data-strong={strong || undefined}>
            {day}
          </span>
        )}
        <span className={s.text}>
          <b>{keepHyphenated(post.title)}</b>
          <span>{firstLine(post)}</span>
          {foot && <small>{foot}</small>}
        </span>
        <Chevron />
      </Link>
    </li>
  )
}
