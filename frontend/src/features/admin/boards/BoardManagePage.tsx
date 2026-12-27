import { useQuery } from '@tanstack/react-query'
import type { BoardId } from '../data/boards/types'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { ADMIN_SAMPLE } from '../sample'
import { adminPath, screenById } from '../screens'
import { ButtonLink, PageHeader, Tabs } from '../ui'
import { CommentsSection } from './CommentsSection'
import { PostsSection } from './PostsSection'
import { POST_NOUN } from './display'
import { useListParams } from './useListParams'

type BoardTab = 'posts' | 'comments'

/**
 * 게시판 관리 (P-ABD-01 팀원 찾기 · P-ABD-02 소식).
 * - 글: 최신순 · 분류로 거르기 · 검색 · 줄을 누르면 오른쪽 판에 내용 · 줄의 [삭제] · 골라서 한꺼번에 삭제 (조건에 맞는 전부도)
 * - 댓글: 다른 탭. 최신순 · 검색 · 원문 보기 · 삭제
 * - 삭제는 실제로 지우지 않고 삭제 상태(누가 · 언제)로. 글을 지우면 달린 댓글도 숨김. 되살리는 화면은 없다
 * - ?post= · ?comment= (대시보드 · 작성 화면) 로 들어오면 그 줄을 강조하고 초점을 준다
 */
export function BoardManagePage({ board }: { board: BoardId }) {
  const repos = useAdminRepos()
  const lp = useListParams()
  const screen = screenById(board === 'teams' ? 'P-ABD-01' : 'P-ABD-02')
  // 공개 사이트의 소식에는 댓글이 없다: 댓글 탭은 팀원 찾기와 예시 화면에서만
  const withComments = board === 'teams' || ADMIN_SAMPLE
  const tab: BoardTab = withComments && (lp.get('tab') === 'comments' || (!lp.get('tab') && !!lp.get('comment'))) ? 'comments' : 'posts'
  const counts = useQuery({
    queryKey: adminKeys.section('boards', 'counts', board),
    queryFn: async () => {
      const [posts, comments] = await Promise.all([repos.boards.listPosts(board, { page: 1 }), repos.boards.listComments(board, { page: 1 })])
      return { posts: posts.total, comments: comments.total }
    },
    enabled: withComments,
  })

  return (
    <>
      <PageHeader title={screen.title} description={screen.summary} actions={board === 'community' ? <ButtonLink to={adminPath.communityWrite()}>소식 쓰기</ButtonLink> : undefined} />
      {withComments ? (
        <Tabs<BoardTab>
          label={screen.title}
          value={tab}
          onChange={(t) => lp.set({ tab: t, post: null, comment: null })}
          items={[
            { value: 'posts', label: POST_NOUN[board], count: counts.data?.posts, panel: <PostsSection board={board} /> },
            { value: 'comments', label: '댓글', count: counts.data?.comments, panel: <CommentsSection board={board} /> },
          ]}
        />
      ) : (
        <PostsSection board={board} />
      )}
    </>
  )
}
