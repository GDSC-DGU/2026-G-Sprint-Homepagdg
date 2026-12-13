import { kstToday } from '@/lib/date'
import { utf8Bytes } from '@/lib/text'
import { LOGIN_REQUIRED_MESSAGE, NOT_AUTHOR_MESSAGE, TeamsError, type TeamsRepository } from './repository'
import { COMMENT_MAX_BYTES, closingSoon, commentTooLong, FILE_MAX, PAGE_SIZE, fileError, guessType, isNew, reopenError, statusOf, validatePost } from './rules'
import { SAMPLE_ACCOUNTS, createSampleSeed, type SeedComment, type SeedPost } from './sampleSeed'
import type { Attachment, Author, PostBrief, PostInput, TeamComment, TeamPost, Viewer } from './types'

/**
 * 예시 구현: 브라우저 메모리에만 둔다 (새로고침하면 처음 예시로 돌아간다. 다른 사람에게 보이지 않는다).
 * 서버가 할 일(로그인 확인, 작성자 확인, 조회수, 자동 마감, 삭제 상태)을 같은 규칙으로 흉내 낸다.
 * '나'는 화면이 넘겨 주는 me (공개 사이트 로그인 사용자). 예시 글의 작성자는 SAMPLE_ACCOUNTS (user-member-01 …).
 * 테스트는 now · delay 를 넘겨 시간을 고정한다.
 */
export interface SampleOptions {
  now?: () => number
  /** 응답 지연 (ms). 화면에서 '불러오는 중'이 보이게 */
  delay?: number
}

const clone = <T>(v: T): T => structuredClone(v)

export function createSampleTeamsRepository({ now = () => Date.now(), delay = 250 }: SampleOptions = {}): TeamsRepository {
  const today = () => kstToday(new Date(now()))
  const seed = createSampleSeed(today(), now())
  const posts: SeedPost[] = seed.posts
  const comments: SeedComment[] = seed.comments
  /** 작성자 userId → 이름 · 기수. 새로 쓴 사람은 로그인 이름으로 더한다 (기수는 모름) */
  const people = new Map<string, Author>(SAMPLE_ACCOUNTS.map((a) => [a.userId, { name: a.name, generation: a.generation }]))
  /** 올렸지만 아직 글에 붙지 않은 파일 */
  const uploads = new Map<string, Attachment>()
  let seq = 0

  const respond = <T>(fn: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      const run = () => {
        try {
          resolve(clone(fn()))
        } catch (e) {
          reject(e)
        }
      }
      if (delay > 0) setTimeout(run, delay)
      else queueMicrotask(run)
    })

  const authorOf = (userId: string): Author => people.get(userId) ?? { name: '알 수 없음', generation: null }

  const view = (p: SeedPost, me: Viewer | null = null): TeamPost => ({
    id: p.id,
    no: posts.filter((x) => x.createdAt <= p.createdAt).length,
    category: p.category,
    title: p.title,
    content: p.content,
    author: authorOf(p.authorId),
    createdAt: p.createdAt,
    editedAt: p.editedAt,
    views: p.views,
    startDate: p.startDate,
    endDate: p.endDate,
    status: statusOf(p.endDate, p.closedByAuthor, today()),
    parts: p.parts,
    headcount: p.headcount,
    contactUrl: p.contactUrl,
    attachments: p.attachments,
    commentCount: comments.filter((c) => c.postId === p.id).length,
    isMine: me !== null && p.authorId === me.userId,
  })

  const brief = (p: SeedPost): PostBrief => ({
    id: p.id,
    category: p.category,
    title: p.title,
    status: statusOf(p.endDate, p.closedByAuthor, today()),
    endDate: p.endDate,
    views: p.views,
    commentCount: comments.filter((c) => c.postId === p.id).length,
  })
  const live = () => posts.filter((p) => !p.deleted)

  const find = (id: string): SeedPost => {
    const p = posts.find((x) => x.id === id)
    if (!p) throw new TeamsError('NOT_FOUND', '없는 게시글입니다.')
    if (p.deleted) throw new TeamsError('DELETED', '삭제된 게시글입니다.')
    return p
  }

  /** 로그인 확인 (서버의 401). 처음 쓰는 사람은 이름을 기억해 둔다 */
  const signedIn = (me: Viewer | null): string => {
    if (!me) throw new TeamsError('UNAUTHORIZED', LOGIN_REQUIRED_MESSAGE)
    if (!people.has(me.userId)) people.set(me.userId, { name: me.name, generation: null })
    return me.userId
  }
  /** 작성자 확인 (서버의 403, F-AUTH-002 2) */
  const ownPost = (id: string, me: Viewer | null): SeedPost => {
    const userId = signedIn(me)
    const p = find(id)
    if (p.authorId !== userId) throw new TeamsError('NOT_AUTHOR', NOT_AUTHOR_MESSAGE)
    return p
  }

  const checkInput = (input: PostInput) => {
    const fields = validatePost(input)
    if (Object.keys(fields).length) throw new TeamsError('INVALID', '입력한 내용을 확인해 주세요.', { fields })
  }

  const takeFiles = (ids: string[], keep: Attachment[] = []): Attachment[] =>
    ids.map((id) => {
      const f = uploads.get(id) ?? keep.find((a) => a.id === id)
      if (!f) throw new TeamsError('INVALID', '첨부파일을 다시 올려 주세요.', { fields: { attachmentIds: '첨부파일을 다시 올려 주세요.' } })
      uploads.delete(id)
      return f
    })

  const clean = (input: PostInput) => ({
    category: input.category,
    title: input.title.trim(),
    content: input.content.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    parts: [...new Set(input.parts)],
    headcount: input.headcount,
    contactUrl: input.contactUrl?.trim() || null,
  })

  return {
    list: (q) =>
      respond(() => {
        const t = today()
        const words = (q.q ?? '').toLowerCase().split(/\s+/).filter(Boolean)
        const rows = posts
          .filter((p) => !p.deleted)
          .filter((p) => !q.category || p.category === q.category)
          .filter((p) => !q.status || statusOf(p.endDate, p.closedByAuthor, t) === q.status)
          .filter((p) => !q.part || p.parts.includes(q.part))
          .filter((p) => {
            if (!words.length) return true
            const hay = `${p.title} ${p.content} ${authorOf(p.authorId).name}`.toLowerCase()
            return words.every((w) => hay.includes(w))
          })
          .sort((a, b) => {
            if (q.sort === 'views') return b.views - a.views || b.createdAt.localeCompare(a.createdAt)
            if (q.sort === 'deadline') {
              // 모집 중인 글을 종료일 가까운 순으로 먼저, 마감된 글은 뒤에 최신순
              const sa = statusOf(a.endDate, a.closedByAuthor, t) === '모집중'
              const sb = statusOf(b.endDate, b.closedByAuthor, t) === '모집중'
              if (sa !== sb) return sa ? -1 : 1
              if (sa) return a.endDate.localeCompare(b.endDate) || b.createdAt.localeCompare(a.createdAt)
            }
            return b.createdAt.localeCompare(a.createdAt)
          })
        const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
        const page = Math.min(q.page, pageCount)
        return { items: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((p) => view(p)), total: rows.length, page, pageCount }
      }),

    summary: () =>
      respond(() => {
        const t = today()
        const weekAgo = now() - 7 * 86_400_000
        const open = live().filter((p) => statusOf(p.endDate, p.closedByAuthor, t) === '모집중')
        return {
          open: open.length,
          newToday: live().filter((p) => isNew(p.createdAt, now())).length,
          total: live().length,
          closingSoon: open
            .filter((p) => closingSoon(p.endDate, '모집중', t))
            .sort((a, b) => a.endDate.localeCompare(b.endDate))
            .slice(0, 3)
            .map(brief),
          popular: live()
            .filter((p) => Date.parse(p.createdAt) >= weekAgo)
            .sort((a, b) => b.views - a.views)
            .slice(0, 5)
            .map(brief),
        }
      }),

    adjacent: (id) =>
      respond(() => {
        const p = find(id)
        const sorted = live().sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        const i = sorted.indexOf(p)
        return { prev: i > 0 ? brief(sorted[i - 1]) : null, next: i < sorted.length - 1 ? brief(sorted[i + 1]) : null }
      }),

    get: (id, me) => respond(() => view(find(id), me)),

    countView: (id) =>
      respond(() => {
        const p = find(id)
        p.views += 1
        return p.views
      }),

    comments: (postId) =>
      respond(() => {
        find(postId)
        return comments
          .filter((c) => c.postId === postId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map((c): TeamComment => ({ id: c.id, postId: c.postId, author: authorOf(c.authorId), content: c.content, createdAt: c.createdAt }))
      }),

    upload: (file, me) =>
      respond(() => {
        signedIn(me)
        const err = fileError(file)
        if (err) throw new TeamsError('INVALID', err)
        const a: Attachment = { id: `file-${Date.now().toString(36)}-${++seq}`, name: file.name, type: file.type || guessType(file.name), size: file.size, url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '' }
        uploads.set(a.id, a)
        return a
      }),

    create: (input, me) =>
      respond(() => {
        const userId = signedIn(me)
        checkInput(input)
        const at = new Date(now()).toISOString()
        const p: SeedPost = { id: `post-${String(posts.length + 1).padStart(2, '0')}`, ...clean(input), authorId: userId, createdAt: at, editedAt: null, views: 0, closedByAuthor: false, attachments: takeFiles(input.attachmentIds.slice(0, FILE_MAX)), deleted: false }
        posts.push(p)
        return view(p, me)
      }),

    update: (id, input, me) =>
      respond(() => {
        const p = ownPost(id, me)
        checkInput(input)
        if (input.status === '모집중') {
          const err = reopenError(input.endDate, today())
          if (err) throw new TeamsError('INVALID', err, { fields: { status: err } })
        }
        Object.assign(p, clean(input), {
          attachments: takeFiles(input.attachmentIds.slice(0, FILE_MAX), p.attachments),
          closedByAuthor: input.status === '마감',
          editedAt: new Date(now()).toISOString(),
        })
        return view(p, me)
      }),

    remove: (id, me) =>
      respond(() => {
        ownPost(id, me).deleted = true
      }),

    addComment: (postId, content, me) =>
      respond(() => {
        const userId = signedIn(me)
        find(postId)
        const text = content.trim()
        if (!text) throw new TeamsError('INVALID', '댓글 내용을 적어 주세요.')
        if (utf8Bytes(text) > COMMENT_MAX_BYTES) throw new TeamsError('INVALID', commentTooLong)
        const c: SeedComment = { id: `comment-${now().toString(36)}-${++seq}`, postId, authorId: userId, content: text, createdAt: new Date(now()).toISOString() }
        comments.push(c)
        return { id: c.id, postId, author: authorOf(userId), content: text, createdAt: c.createdAt }
      }),
  }
}
