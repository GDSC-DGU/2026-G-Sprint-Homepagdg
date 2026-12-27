import { useQuery } from '@tanstack/react-query'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useToday } from '@/hooks/useToday'
import { daysUntil, kstToday } from '@/lib/date'
import { errorMessage } from '../data/common/errors'
import { NEW_WINDOW_HOURS, excerpt, fromDashboardBoard, type UpcomingSchedule } from '../data/dashboard/dashboard'
import { loadTodos, type AdminTodo } from '../data/dashboard/todo'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_SAMPLE } from '../sample'
import { adminPath } from '../screens'
import { Button, ButtonLink, PageHeader, formatDateTimeLong, formatDaySpan, formatNumber, relativeTime } from '../ui'
import { useNow } from './useNow'
import s from './dashboard.module.css'

interface Query<T> {
  data?: T
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => unknown
}

/** 불러오는 중 · 실패 · 비어 있음을 나눠 그린다 (빈 목록과 실패를 헷갈리지 않게) */
function QueryState<T>({ query, empty, emptyText, children }: { query: Query<T>; empty: (data: T) => boolean; emptyText: ReactNode; children: (data: T) => ReactNode }) {
  if (query.isPending)
    return (
      <div className={s.skeleton} role="status" aria-label="불러오는 중입니다">
        <span style={{ width: '62%' }} />
        <span style={{ width: '48%' }} />
        <span style={{ width: '56%' }} />
      </div>
    )
  if (query.isError || query.data === undefined)
    return (
      <div className={s.failed} role="alert">
        <p>{errorMessage(query.error)}</p>
        <Button variant="secondary" size="xs" onClick={() => void query.refetch()}>
          다시 불러오기
        </Button>
      </div>
    )
  if (empty(query.data)) return <div className={s.none}>{emptyText}</div>
  return <>{children(query.data)}</>
}

/** 지금 할 일: 회차마다 다음 단계 하나. 맨 앞(가장 급한 일)만 주황 버튼 */
function Todos({ query }: { query: Query<AdminTodo[]> }) {
  const id = useId()
  return (
    <section className={s.todo} aria-labelledby={id}>
      <h2 id={id}>
        지금 할 일
        {!!query.data?.length && <span>{query.data.length}</span>}
      </h2>
      <QueryState
        query={query}
        empty={(list) => list.length === 0}
        emptyText={
          <>
            <p className={s.todoTitle}>모두 처리했습니다</p>
            <p>새로 할 일이 생기면 여기에 표시됩니다.</p>
          </>
        }
      >
        {(list) => (
          <ul>
            {list.map((x, i) => (
              <li key={x.id}>
                <div>
                  <p className={s.todoTitle}>{x.title}</p>
                  <p>{x.detail}</p>
                </div>
                <ButtonLink variant={i === 0 ? 'primary' : 'secondary'} to={x.to}>
                  {x.action}
                </ButtonLink>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </section>
  )
}

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <section className={s.block} aria-labelledby={id}>
      <div className={s.blockHead}>
        <h2 id={id}>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

const ymdOf = (iso: string) => kstToday(new Date(iso))

function leftText(start: string, end: string, today: string): string {
  const days = daysUntil(start, today)
  if (days > 0) return `${days}일 남음`
  return start === end ? '오늘' : '진행 중'
}

function ScheduleRow({ item, today }: { item: UpcomingSchedule; today: string }) {
  const start = ymdOf(item.startAt)
  const end = ymdOf(item.endAt)
  return (
    <li className={s.event}>
      <span className={s.day}>{formatDaySpan(start, end)}</span>
      <b>{item.title}</b>
      <span className={s.left}>{leftText(start, end, today)}</span>
    </li>
  )
}

/**
 * 대시보드 (P-ACM-03, F-OPS-002): 지금 할 일 → 최근 글과 댓글 5개씩 → 다가오는 일정 4개.
 * 할 일은 이미 있는 목록 API 로 계산하고(data/dashboard/todo.ts), 나머지는 한 번에 불러온다(API-OPS-009).
 * 방문자 수는 서버가 값을 주면 제목 아래에 적는다 (예시 저장소에는 방문 기록이 없어 null).
 */
export function DashboardPage() {
  const repos = useAdminRepos()
  const today = useToday()
  const now = useNow()
  const summary = useQuery({ queryKey: adminKeys.section('dashboard', 'summary'), queryFn: () => repos.dashboard.get() })
  const todos = useQuery({ queryKey: adminKeys.section('dashboard', 'todos'), queryFn: () => loadTodos(repos, Date.now()) })
  const stats = summary.data?.stats
  const visitors = stats && stats.visitors.today !== null && stats.visitors.thisWeek !== null ? `오늘 방문자 ${formatNumber(stats.visitors.today)}명, 이번 주 방문자 ${formatNumber(stats.visitors.thisWeek)}명입니다.` : undefined
  const fresh = (n: number | undefined) => n !== undefined && <span className={s.fresh}>{`${NEW_WINDOW_HOURS}시간 동안 ${formatNumber(n)}개`}</span>

  return (
    <>
      <PageHeader title="대시보드" description={`${formatDateTimeLong(now)} 기준입니다.${ADMIN_SAMPLE ? ' 예시 데이터입니다.' : ''}`} meta={visitors} />
      <Todos query={todos} />

      <div className={s.pair}>
        <Block title="최근 글" aside={fresh(stats?.newPostCount)}>
          <QueryState query={summary} empty={(d) => d.recentPosts.length === 0} emptyText="최근 글이 없습니다.">
            {(d) => (
              <ul className={s.list}>
                {d.recentPosts.map((p) => (
                  <li key={p.postId}>
                    <Link to={`${adminPath.board(fromDashboardBoard(p.board))}?post=${encodeURIComponent(p.postId)}`}>
                      <b>{p.title}</b>
                      <time dateTime={p.createdAt}>{relativeTime(p.createdAt, now)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </Block>
        <Block title="최근 댓글" aside={fresh(stats?.newCommentCount24h)}>
          <QueryState query={summary} empty={(d) => d.recentComments.length === 0} emptyText="최근 댓글이 없습니다.">
            {(d) => (
              <ul className={s.list}>
                {d.recentComments.map((c) => (
                  <li key={c.commentId}>
                    <Link to={`${adminPath.board(fromDashboardBoard(c.board))}?comment=${encodeURIComponent(c.commentId)}`}>
                      <span>{excerpt(c.content, 100)}</span>
                      <time dateTime={c.createdAt}>{relativeTime(c.createdAt, now)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </Block>
      </div>

      <Block
        title="다가오는 일정"
        aside={
          <Link className="link-text" to="/about#upcoming">
            전체 일정 보기
          </Link>
        }
      >
        <QueryState query={summary} empty={(d) => d.upcomingSchedules.length === 0} emptyText="다가오는 일정이 없습니다.">
          {(d) => (
            <ul className={s.list}>
              {d.upcomingSchedules.map((item) => (
                <ScheduleRow key={item.scheduleId} item={item} today={today} />
              ))}
            </ul>
          )}
        </QueryState>
      </Block>
    </>
  )
}
