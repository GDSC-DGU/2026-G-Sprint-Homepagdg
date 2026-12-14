import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PLACE_BY_ID } from '@/config/places'
import { useToday } from '@/hooks/useToday'
import { kstToday, shortDate, weekday } from '@/lib/date'
import { BOARD_LABEL } from '../data/boards/types'
import { errorMessage } from '../data/common/errors'
import { NEW_WINDOW_HOURS, excerpt, fromDashboardBoard, type DashboardData, type UpcomingSchedule } from '../data/dashboard/dashboard'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_SAMPLE } from '../sample'
import { adminPath } from '../screens'
import { Button, PageHeader, Panel, formatDay, formatNumber, formatPeriod, relativeTime } from '../ui'
import { useNow } from './useNow'
import s from './dashboard.module.css'

/** 불러오는 중 · 실패 · 비어 있음을 나눠 그린다 (빈 목록과 실패를 헷갈리지 않게) */
function QueryState<T>({
  query,
  empty,
  emptyText,
  children,
}: {
  query: { data?: T; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }
  empty: (data: T) => boolean
  emptyText: string
  children: (data: T) => ReactNode
}) {
  if (query.isPending)
    return (
      <div className={s.skeleton} aria-hidden="true">
        <span style={{ width: '82%' }} />
        <span style={{ width: '64%' }} />
        <span style={{ width: '74%' }} />
      </div>
    )
  if (query.isError || query.data === undefined)
    return (
      <div className={`${s.state} ${s.stateError}`} role="alert">
        {errorMessage(query.error)}
        <Button variant="secondary" size="xs" onClick={() => void query.refetch()}>
          다시 불러오기
        </Button>
      </div>
    )
  if (empty(query.data)) return <p className={s.state}>{emptyText}</p>
  return <>{children(query.data)}</>
}

function Metrics({ data }: { data: DashboardData | undefined }) {
  const v = (n: number | null | undefined, unit: string) =>
    n === undefined || n === null ? (
      <span className={s.value}>–</span>
    ) : (
      <span className={s.value}>
        {formatNumber(n)}
        <span className={s.unit}>{unit}</span>
      </span>
    )
  const visitorSub = (n: number | null | undefined, rule: string) => (n === undefined ? ' ' : n === null ? '서버 연결 후 표시' : rule)
  const stats = data?.stats
  return (
    <section aria-labelledby="metrics-title">
      <h2 id="metrics-title" className="visually-hidden">
        운영 지표
      </h2>
      <dl className={s.metrics} aria-busy={!data || undefined}>
        <div className={s.metric}>
          <dt>오늘 방문자</dt>
          <dd>
            {v(stats?.visitors.today, '명')}
            <span className={s.sub}>
              {visitorSub(stats?.visitors.today, '오늘 0시부터 · 중복 제외')}
            </span>
          </dd>
        </div>
        <div className={s.metric}>
          <dt>이번 주 방문자</dt>
          <dd>
            {v(stats?.visitors.thisWeek, '명')}
            <span className={s.sub}>
              {visitorSub(stats?.visitors.thisWeek, '월요일 0시부터 · 중복 제외')}
            </span>
          </dd>
        </div>
        <div className={s.metric}>
          <dt>새로운 게시글</dt>
          <dd>
            {v(stats?.newPostCount, '개')}
            <span className={s.sub}>{stats ? 'Teams · Community 합계' : ' '}</span>
          </dd>
        </div>
        <div className={s.metric}>
          <dt>새로운 댓글</dt>
          <dd>
            {v(stats?.newCommentCount24h, '개')}
            <span className={s.sub}>{stats ? 'Teams · Community 합계' : ' '}</span>
          </dd>
        </div>
      </dl>
      <p className={s.note}>새로운 게시글 · 댓글은 최근 {NEW_WINDOW_HOURS}시간 안에 올라온 것입니다. 방문자와 날짜는 한국 시간 기준입니다.</p>
    </section>
  )
}

function ScheduleRow({ item, today }: { item: UpcomingSchedule; today: string }) {
  const start = kstToday(new Date(item.startAt))
  const end = kstToday(new Date(item.endAt))
  return (
    <li className={s.event}>
      <p className={s.date}>
        <span className={s.day}>{shortDate(start, today)}</span>
        <span className={s.weekday}>{weekday(start)}요일</span>
      </p>
      <div className={s.eventBody}>
        <p className={s.eventTitle}>{item.title}</p>
        {end !== start && <p className={s.period}>기간 {formatPeriod(start, end)}</p>}
      </div>
    </li>
  )
}

/**
 * 대시보드 (P-ACM-03, F-OPS-002, API-OPS-009): 지표(방문자 · 새 글 · 새 댓글) · 최근 게시글 5 · 최근 댓글 5 · 다가오는 일정 4.
 * 한 번에 불러온다. 게시글 · 댓글은 게시판 구역의 예시 데이터(store)를 그대로 읽어서, 게시판 관리에서 지우면 여기서도 사라진다.
 */
export function DashboardPage() {
  const repos = useAdminRepos()
  const today = useToday()
  const now = useNow()
  const summary = useQuery({ queryKey: adminKeys.section('dashboard', 'summary'), queryFn: () => repos.dashboard.get() })

  return (
    <>
      <PageHeader title="대시보드" description="방문자와 새 글 · 댓글 · 다가오는 일정을 한눈에 봅니다." meta={`오늘 ${formatDay(today)} 기준`} />
      <Metrics data={summary.data} />

      <div className={s.grid}>
        <div className={s.col}>
          <Panel
            title="새로운 게시글"
            description="Teams · Community 최신 5개"
            flush
            actions={
              <Link className="link-go" to={adminPath.teams}>
                전체 보기
              </Link>
            }
          >
            <QueryState query={summary} empty={(d) => d.recentPosts.length === 0} emptyText="최근 게시글이 없습니다.">
              {(d) => (
                <ul className={s.list}>
                  {d.recentPosts.map((p) => (
                    <li key={p.postId}>
                      <Link className={s.item} to={`${adminPath.board(fromDashboardBoard(p.board))}?post=${encodeURIComponent(p.postId)}`}>
                        <span className={s.itemMain}>
                          <span className={s.itemMeta}>{BOARD_LABEL[fromDashboardBoard(p.board)]}</span>
                          <span className={s.itemTitle}>{p.title}</span>
                        </span>
                        <span className={s.time}>
                          <time dateTime={p.createdAt}>{relativeTime(p.createdAt, now)}</time>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </QueryState>
          </Panel>

          <Panel title="새로운 댓글" description={ADMIN_SAMPLE ? 'Teams · Community 최신 5개' : 'Teams 최신 5개'} flush>
            <QueryState query={summary} empty={(d) => d.recentComments.length === 0} emptyText="최근 댓글이 없습니다.">
              {(d) => (
                <ul className={s.list}>
                  {d.recentComments.map((c) => (
                    <li key={c.commentId}>
                      <Link className={s.item} to={`${adminPath.board(fromDashboardBoard(c.board))}?comment=${encodeURIComponent(c.commentId)}`}>
                        <span className={s.itemMain}>
                          <span className={s.itemMeta}>{BOARD_LABEL[fromDashboardBoard(c.board)]} 댓글</span>
                          <span className={s.itemText}>{excerpt(c.content)}</span>
                        </span>
                        <span className={s.time}>
                          <time dateTime={c.createdAt}>{relativeTime(c.createdAt, now)}</time>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </QueryState>
          </Panel>
        </div>

        <Panel
          title="다가오는 일정"
          description="가까운 일정 4개 · 행사와 지원 마감"
          flush
          actions={
            <Link className="link-go" to={`${PLACE_BY_ID.about.path}#now`}>
              캘린더 보기
            </Link>
          }
        >
          <QueryState query={summary} empty={(d) => d.upcomingSchedules.length === 0} emptyText="다가오는 일정이 없습니다.">
            {(d) => (
              <ul className={s.schedule}>
                {d.upcomingSchedules.map((item) => (
                  <ScheduleRow key={item.scheduleId} item={item} today={today} />
                ))}
              </ul>
            )}
          </QueryState>
        </Panel>
      </div>
    </>
  )
}
