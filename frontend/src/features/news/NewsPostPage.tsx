import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { NEWS_LOAD, NEWS_POST, NEWS_TOP } from '@/content/news'
import { fill } from '@/features/home/homeData'
import { TeamsError } from '@/features/teams/data/repository'
import { Files } from '@/features/teams/Files'
import { BackLink, EndNotice, LoadState } from '@/features/teams/parts'
import { PostBody } from '@/features/teams/PostBody'
import { usePageTitle } from '@/hooks/usePageTitle'
import { keepHyphenated } from '@/lib/text'
import { useNews, useNewsPost, useNewsRepo } from './data/newsRepo'
import { neighbors, postedOn, whenLabel } from './data/rules'
import type { NewsDetail, NewsPost } from './data/types'
import type { FromNews } from './NewsListPage'
import s from './news.module.css'

/**
 * 소식 글 (/news/:postId, 2026-12-23 새 디자인). 한 단(720): 분류 · 제목 · 게시일 → 일시(세션과 행사) → 본문 → 첨부 → 다음 소식과 이전 소식.
 * 본문의 https:// 주소는 링크가 된다 (행사 페이지 주소를 본문에 적는다).
 */
export function NewsPostPage() {
  const { postId = '' } = useParams()
  const post = useNewsPost(postId)
  usePageTitle(post.data?.title, NEWS_TOP.title)
  const navigate = useNavigate()
  const { from = '', direct } = (useLocation().state as FromNews | null) ?? {}
  const list = `/news${from}`

  if (post.error instanceof TeamsError && (post.error.code === 'DELETED' || post.error.code === 'NOT_FOUND'))
    return (
      <EndNotice {...NEWS_LOAD.gone}>
        <Link className="btn-primary" to={list}>
          {NEWS_LOAD.back}
        </Link>
      </EndNotice>
    )
  return (
    <div className="container">
      <div className={s.post}>
        {/* 목록에서 바로 왔으면 뒤로 가기로: 보던 자리까지 그대로 돌아간다 */}
        <BackLink
          to={list}
          onClick={(e) => {
            if (!direct || e.metaKey || e.ctrlKey || e.shiftKey) return
            e.preventDefault()
            navigate(-1)
          }}
        >
          {NEWS_POST.back}
        </BackLink>
        {post.data ? <Article key={post.data.id} post={post.data} from={from} /> : <LoadState query={post} lines={3} text={NEWS_LOAD} />}
      </div>
    </div>
  )
}

function Article({ post, from }: { post: NewsDetail; from: string }) {
  const repo = useNewsRepo()
  const when = whenLabel(post)
  return (
    <article aria-labelledby="post-title">
      <header className={s.head}>
        <p className={s.tag}>{post.category}</p>
        <h1 id="post-title">{keepHyphenated(post.title)}</h1>
        <p className={s.by}>
          <span>{fill(NEWS_POST.by, { author: post.author, day: postedOn(post) })}</span>
          {post.edited && <span>{NEWS_POST.edited}</span>}
        </p>
      </header>
      {when && (
        <dl className={s.when}>
          <dt>{NEWS_POST.when}</dt>
          <dd>{when}</dd>
        </dl>
      )}
      <PostBody content={post.content} links />
      {post.attachments.length > 0 && <Files files={post.attachments} urlOf={(file) => repo.fileUrl(file)} />}
      <Neighbors id={post.id} from={from} />
    </article>
  )
}

function Neighbors({ id, from }: { id: string; from: string }) {
  const { next, prev } = neighbors(useNews().data ?? [], id)
  if (!next && !prev) return null
  const row = (label: string, p?: NewsPost) =>
    p && (
      <li>
        <Link to={`/news/${p.id}`} state={{ from } satisfies FromNews}>
          <span>{label}</span>
          <b>{p.title}</b>
        </Link>
      </li>
    )
  return (
    <nav className={s.near} aria-label={NEWS_POST.others}>
      <ul>
        {row(NEWS_POST.next, next)}
        {row(NEWS_POST.prev, prev)}
      </ul>
    </nav>
  )
}
