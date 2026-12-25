import { createBoardCall, fileUrlOf, KNOWN, seg, toFile, type ApiFile, type ApiPage, type BoardApiOptions } from '@/features/teams/data/boardApi'
import type { NewsRepository } from './repository'
import type { NewsCategory, NewsDetail, NewsPost } from './types'

/** 한 번에 받는 글 수 (서버 최대) */
const SIZE = 100
const CATEGORY: Record<string, NewsCategory> = { NOTICE: '공지', SESSION: '세션', EVENT: '행사', INFO: '정보 공유', ETC: '기타' }

interface ApiPost {
  postId: string
  category: string
  title: string
  content: string
  authorName: string
  startDate: string | null
  endDate: string | null
  createdAt: string
  isEdited: boolean
}
type ApiList = ApiPage & { pinned: ApiPost[]; content: ApiPost[] }
type ApiDetail = ApiPost & { board: 'TEAMS' | 'COMMUNITY'; attachments: ApiFile[] }

const toPost = (p: ApiPost): NewsPost => ({
  id: p.postId,
  category: CATEGORY[p.category] ?? '기타',
  title: p.title,
  content: p.content,
  author: p.authorName,
  createdAt: p.createdAt,
  edited: p.isEdited,
  startDate: p.startDate,
  endDate: p.endDate,
})

/** 실제 서버의 소식 게시판 (API-BRD-001 · 002 · 010, board 는 늘 COMMUNITY). 읽기만 하고 로그인은 필요 없다 */
export function createHttpNewsRepository(options: BoardApiOptions): NewsRepository {
  const call = createBoardCall(options)
  const page = (n: number) => call<ApiList>('GET', `/posts?board=COMMUNITY&size=${SIZE}&page=${n}`)
  return {
    all: async () => {
      const first = await page(0)
      const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => page(i + 1)))
      // 최신 공지 3개는 pinned 로 따로 온다. 합쳐서 최신순으로 두고 묶는 일은 화면이 한다
      const posts = [...first.pinned, ...[first, ...rest].flatMap((p) => p.content)].map(toPost)
      return posts.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    },
    get: async (id): Promise<NewsDetail> => {
      const p = await call<ApiDetail>('GET', `/posts/${seg(id)}`)
      // 팀원 찾기의 글은 여기서는 없는 글이다
      if (p.board !== 'COMMUNITY') throw KNOWN.NOT_FOUND()
      return { ...toPost(p), attachments: p.attachments.map(toFile) }
    },
    fileUrl: (file) => fileUrlOf(call, file),
  }
}
