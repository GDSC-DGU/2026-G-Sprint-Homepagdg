import { describe, expect, it } from 'vitest'
import { TeamsError } from './repository'
import { utf8Bytes } from '@/lib/text'
import { COMMENT_MAX, CONTENT_MAX, TITLE_MAX, authorLabel, bodyBlocks, closingSoon, contactAction, contactLabel, contactUrlError, dueBadge, fileError, isExampleLink, lineOf, listSearch, pageWindow, parseListParams, partsLabel, periodLabel, sizeLabel, statusOf, timeAgo, toContactUrl, validatePost } from './rules'
import { createSampleTeamsRepository } from './sampleRepository'
import { SAMPLE_ACCOUNTS, createSampleSeed } from './sampleSeed'
import type { PostInput, Viewer } from './types'

const NOW = Date.parse('2026-11-03T03:00:00Z') // 한국 12:00
const repo = (now = () => NOW) => createSampleTeamsRepository({ now, delay: 0 })
/** 예시 글 작성자 중 한 명 (김민준, 4기) · 처음 쓰는 회원 · 다른 회원 */
const MEMBER: Viewer = { userId: SAMPLE_ACCOUNTS[0].userId, name: SAMPLE_ACCOUNTS[0].name }
const NEWBIE: Viewer = { userId: 'example-member-01', name: '예시 멤버 01' }
const OTHER: Viewer = { userId: SAMPLE_ACCOUNTS[1].userId, name: SAMPLE_ACCOUNTS[1].name }
const input = (extra: Partial<PostInput> = {}): PostInput => ({
  category: '스터디',
  title: '예시 테스트 글',
  startDate: '2026-11-03',
  endDate: '2026-11-20',
  parts: ['frontend'],
  headcount: 3,
  contactUrl: null,
  content: '예시 내용',
  attachmentIds: [],
  ...extra,
})
const rejects = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('실패해야 합니다')
    },
    (e: TeamsError) => e,
  )
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p
    return 'OK'
  } catch (e) {
    return e instanceof TeamsError ? e.code : 'OTHER'
  }
}

describe('팀원 찾기 규칙', () => {
  it('종료일 다음 날부터 마감, 작성자가 마감하면 바로 마감', () => {
    expect(statusOf('2026-11-03', false, '2026-11-03')).toBe('모집중')
    expect(statusOf('2026-11-02', false, '2026-11-03')).toBe('마감')
    expect(statusOf('2026-12-01', true, '2026-11-03')).toBe('마감')
  })

  it('필수 칸 · 기간 순서 · 링크 모양을 확인한다', () => {
    expect(validatePost(input())).toEqual({})
    const e = validatePost(input({ title: ' ', content: '', endDate: '2026-11-01', contactUrl: 'javascript:alert(1)' }))
    expect(Object.keys(e).sort()).toEqual(['contactUrl', 'content', 'endDate', 'title'])
    expect(validatePost(input({ startDate: '', endDate: '' }))).toEqual({ startDate: '시작일을 선택해 주세요.', endDate: '마감일을 선택해 주세요.' })
  })

  it('연락 링크: https:// 를 안 적어도 붙여 주고, 주소가 아니면 알린다', () => {
    expect(toContactUrl('  ')).toBeNull()
    expect(toContactUrl('discord.gg/abc')).toBe('https://discord.gg/abc')
    expect(toContactUrl('https://open.kakao.com/o/abc')).toBe('https://open.kakao.com/o/abc')
    const bad = (typed: string) => contactUrlError(toContactUrl(typed)!) !== null
    expect(['discord.gg/abc', 'open.kakao.com/o/abc', 'http://a.kr/x'].filter(bad)).toEqual([])
    expect(['카카오톡', 'javascript:alert(1)', 'mailto:a@b.kr', 'ftp://a.kr'].filter(bad)).toHaveLength(4)
  })

  it('길이: 제목 100자 · 내용 1,000자. 지키면 API 의 바이트 제한(300 · 3000 · 댓글 500)도 늘 지킨다', () => {
    expect(validatePost(input({ title: '가'.repeat(100), content: '나'.repeat(1000) }))).toEqual({})
    expect(validatePost(input({ title: '가'.repeat(101), content: '나'.repeat(1001) }))).toEqual({ title: '제목을 100자 이내로 입력해 주세요.', content: '내용을 1,000자 이내로 입력해 주세요.' })
    for (const ch of ['가', 'a', '😀', '漢', '…']) {
      const most = (max: number) => utf8Bytes(ch.repeat(Math.floor(max / ch.length)))
      expect([most(TITLE_MAX) <= 300, most(CONTENT_MAX) <= 3000, most(COMMENT_MAX) <= 500], ch).toEqual([true, true, true])
    }
    expect(validatePost(input({ attachmentIds: ['a', 'b', 'c'] }))).toHaveProperty('attachmentIds')
  })

  it('첨부: PDF · JPG · PNG, 10MB 까지', () => {
    expect(fileError({ name: 'a.pdf', type: 'application/pdf', size: 1000 })).toBeNull()
    expect(fileError({ name: 'a.hwp', type: '', size: 1000 })).not.toBeNull()
    expect(fileError({ name: 'a.png', type: 'image/png', size: 11 * 1024 * 1024 })).not.toBeNull()
    expect(sizeLabel(1_258_291)).toBe('1.2MB')
  })

  it('목록 주소 ↔ 거르기 (잘못된 값은 버린다)', () => {
    const q = parseListParams(new URLSearchParams('cat=스터디&status=모집중&part=frontend&q=리액트&sort=deadline&page=2'))
    expect(q).toEqual({ category: '스터디', status: '모집중', part: 'frontend', q: '리액트', sort: 'deadline', page: 2 })
    expect(parseListParams(new URLSearchParams(listSearch(q)))).toEqual(q)
    expect(parseListParams(new URLSearchParams('cat=없는분류&page=-3'))).toEqual({ page: 1 })
  })

  it('마감 표시 · 시각 · 연락 이름', () => {
    expect(closingSoon('2026-11-05', '모집중', '2026-11-03')).toBe(true)
    expect(closingSoon('2026-11-10', '모집중', '2026-11-03')).toBe(false)
    expect(timeAgo('2026-11-03T02:30:00Z', NOW)).toBe('30분 전')
    expect(timeAgo('2026-10-30T02:30:00Z', NOW)).toBe('10.30')
    expect([dueBadge('2026-11-03', '모집중', '2026-11-03'), dueBadge('2026-11-06', '모집중', '2026-11-03'), dueBadge('2026-11-07', '모집중', '2026-11-03'), dueBadge('2026-11-07', '마감', '2026-11-03')]).toEqual([
      { label: '오늘 마감', tone: 'today' },
      { label: '3일 남음', tone: 'soon' },
      { label: '4일 남음', tone: 'open' },
      { label: '마감', tone: 'closed' },
    ])
    expect(timeAgo('2025-12-05T02:30:00Z', NOW)).toBe('2025.12.5')
    expect(contactLabel('https://open.kakao.com/o/abc')).toBe('오픈채팅')
    expect(contactLabel('https://discord.gg/abc')).toBe('디스코드')
    expect(contactAction('https://open.kakao.com/o/abc')).toBe('오픈채팅으로 연락하기')
    expect(contactAction('https://discord.gg/abc')).toBe('디스코드로 연락하기')
    expect(contactAction('https://forms.gle/abc')).toBe('구글 폼으로 연락하기')
    expect(contactAction('https://example.com/x')).toBe('연락 링크 열기')
  })

  it('쪽 번호는 지금 쪽을 가운데 두고 다섯 개', () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3])
    expect(pageWindow(5, 9)).toEqual([3, 4, 5, 6, 7])
    expect(pageWindow(9, 9)).toEqual([5, 6, 7, 8, 9])
  })

  it('모집 기간 표시: 올해면 해를 빼고, 해가 다르면 둘 다 적는다', () => {
    expect(periodLabel('2026-10-14', '2026-10-31', '2026-11-03')).toBe('10.14~10.31')
    expect(periodLabel('2026-12-05', '2027-01-10', '2026-11-03')).toBe('2026.12.5~2027.1.10')
    expect(periodLabel('2025-03-02', '2025-03-09', '2026-11-03')).toBe('2025.3.2~3.9')
    expect(periodLabel('2026-11-03', '2026-11-03', '2026-11-03')).toBe('11.3 하루')
  })

  it('작성자 · 파트 표시', () => {
    expect(authorLabel({ name: '김민준', generation: 4 })).toBe('김민준 4기')
    expect(authorLabel({ name: '김민준', generation: null })).toBe('김민준')
    expect(partsLabel(['backend', 'frontend'])).toBe('Frontend, Backend')
    expect(partsLabel([])).toBe('파트 무관')
  })

  it('본문을 문단과 목록으로 나누고, 검색 중이면 찾은 말이 든 줄을 고른다', () => {
    const text = '첫 줄\n둘째 줄\n\n- 하나\n- 둘\n이어서\n\n\n끝'
    expect(bodyBlocks(text)).toEqual([
      { kind: 'p', lines: ['첫 줄', '둘째 줄'], gap: false },
      { kind: 'ul', lines: ['하나', '둘'], gap: true },
      { kind: 'p', lines: ['이어서'], gap: false },
      { kind: 'p', lines: ['끝'], gap: true },
    ])
    expect(lineOf(text, [])).toBe('첫 줄')
    expect(lineOf(text, ['둘'])).toBe('둘째 줄')
    expect(lineOf(text, ['없는말'])).toBe('첫 줄')
  })

  it('예시 글의 연락 링크는 모두 실제 채팅방이 아닌 예시 주소다', () => {
    const urls = createSampleSeed('2026-11-03', NOW).posts.flatMap((p) => (p.contactUrl ? [p.contactUrl] : []))
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.filter((u) => !isExampleLink(u))).toEqual([])
    expect(isExampleLink('https://open.kakao.com/o/gabc')).toBe(false)
  })
})

describe('예시 저장소', () => {
  it('프로토타입 데이터: 작성자는 관리자 화면 일반 회원과 같은 id, 글은 세 쪽, 모집중 · 마감이 섞인다', async () => {
    const r = repo()
    const all = await r.list({ page: 1 })
    expect(all.total).toBeGreaterThan(20)
    for (const a of SAMPLE_ACCOUNTS) expect(a.userId).toMatch(/^user-member-\d{2}$/)
    expect(all.items.every((p) => p.isMine === false)).toBe(true)
    const open = await r.list({ page: 1, status: '모집중' })
    expect(open.total).toBeGreaterThan(0)
    expect(open.total).toBeLessThan(all.total)
  })

  it('정렬: 마감 임박순은 모집 중인 글을 종료일 가까운 순으로 먼저, 조회순은 조회수 순', async () => {
    const r = repo()
    const d = await r.list({ page: 1, sort: 'deadline' })
    const open = d.items.filter((p) => p.status === '모집중')
    expect(d.items.slice(0, open.length).every((p) => p.status === '모집중')).toBe(true)
    expect(open.map((p) => p.endDate)).toEqual([...open.map((p) => p.endDate)].sort())
    const v = await r.list({ page: 1, sort: 'views' })
    expect(v.items.map((p) => p.views)).toEqual([...v.items.map((p) => p.views)].sort((a, b) => b - a))
  })

  it('목록 위 숫자는 전체 글과 모집 중인 글, 마감 임박(3일 안) 글이 있다', async () => {
    const r = repo()
    const open = await r.list({ page: 1, status: '모집중' })
    // 거르기와 상관없이 게시판 전체를 센다
    expect(open.counts).toEqual({ total: (await r.list({ page: 1 })).total, open: open.total })
    const first = (await r.list({ page: 1, status: '모집중', sort: 'deadline' })).items[0]
    expect(closingSoon(first.endDate, first.status, '2026-11-03')).toBe(true)
  })

  it('이전 · 다음 글', async () => {
    const r = repo()
    const newest = (await r.list({ page: 1 })).items[0]
    const adj = await r.adjacent(newest.id)
    expect(adj.next).toBeNull()
    expect(adj.prev).not.toBeNull()
  })

  it('한 쪽 10개, 최신순, 거르기를 함께 적용', async () => {
    const r = repo()
    const page1 = await r.list({ page: 1 })
    expect(page1.items).toHaveLength(10)
    expect(page1.items[0].createdAt >= page1.items[1].createdAt).toBe(true)
    const study = await r.list({ page: 1, category: '스터디', status: '모집중' })
    expect(study.items.every((p) => p.category === '스터디' && p.status === '모집중')).toBe(true)
    const fe = await r.list({ page: 1, part: 'frontend' })
    // 파트를 고르지 않은 글(파트 무관)도 함께 나온다
    expect(fe.items.every((p) => p.parts.includes('frontend') || p.parts.length === 0)).toBe(true)
    expect(fe.total).toBeLessThan((await r.list({ page: 1 })).total)
    expect((await r.list({ page: 1, q: '없는검색어zz' })).total).toBe(0)
  })

  it('글쓰기 · 댓글 · 첨부는 로그인한 회원만 (로그인 전 · 끝남은 UNAUTHORIZED)', async () => {
    const r = repo()
    expect(await codeOf(r.create(input(), null))).toBe('UNAUTHORIZED')
    expect(await codeOf(r.addComment('post-01', '댓글', null))).toBe('UNAUTHORIZED')
    expect(await codeOf(r.upload(new File(['x'], 'a.pdf', { type: 'application/pdf' }), null))).toBe('UNAUTHORIZED')
  })

  it('글쓰기: 로그인한 이름으로 저장되고 맨 위에 온다. 예시 작성자면 기수도, 처음 쓰는 회원은 이름만', async () => {
    const r = repo()
    const all = await r.list({ page: 1 })
    const p = await r.get((await r.create(input(), MEMBER)).id, MEMBER)
    expect(p.author).toEqual({ name: SAMPLE_ACCOUNTS[0].name, generation: 4 })
    expect(p.isMine).toBe(true)
    expect((await r.list({ page: 1 })).items[0].id).toBe(p.id)
    expect(p.id).toBe(`post-${all.total + 1}`)
    expect(await codeOf(r.create(input({ title: '' }), MEMBER))).toBe('INVALID')
    const mine = await r.get((await r.create(input(), NEWBIE)).id, NEWBIE)
    expect(mine.author).toEqual({ name: '예시 멤버 01', generation: null })
  })

  it('isMine: 작성자 본인에게만 true (로그인 전 · 다른 회원은 false)', async () => {
    const r = repo()
    const p = await r.create(input(), NEWBIE)
    expect((await r.get(p.id, NEWBIE)).isMine).toBe(true)
    expect((await r.get(p.id, OTHER)).isMine).toBe(false)
    expect((await r.get(p.id, null)).isMine).toBe(false)
  })

  it('수정 · 삭제는 작성자만 (NOT_AUTHOR). 마감은 바로, 지난 종료일로는 다시 모집중이 안 된다', async () => {
    const r = repo()
    const p = await r.create(input(), NEWBIE)
    const other = await rejects(r.update(p.id, { ...input(), status: '모집중' }, OTHER))
    expect([other.code, other.message]).toEqual(['NOT_AUTHOR', '작성자만 글을 수정하거나 삭제할 수 있습니다.'])
    expect(await codeOf(r.remove(p.id, OTHER))).toBe('NOT_AUTHOR')
    expect(await codeOf(r.remove(p.id, null))).toBe('UNAUTHORIZED')
    await r.update(p.id, { ...input(), status: '마감' }, NEWBIE)
    expect(await r.get(p.id, NEWBIE)).toMatchObject({ status: '마감', edited: false })
    await r.update(p.id, { ...input({ title: '고친 제목' }), status: '모집중' }, NEWBIE)
    expect(await r.get(p.id, NEWBIE)).toMatchObject({ title: '고친 제목', edited: true })
    expect(await codeOf(r.update(p.id, { ...input({ startDate: '2026-10-01', endDate: '2026-10-10' }), status: '모집중' }, NEWBIE))).toBe('INVALID')
    await r.remove(p.id, NEWBIE)
    expect(await codeOf(r.get(p.id, NEWBIE))).toBe('DELETED')
    expect((await r.list({ page: 1 })).items.some((x) => x.id === p.id)).toBe(false)
  })

  it('예시 글도 그 작성자로 로그인하면 고칠 수 있다', async () => {
    const r = repo()
    const seedPost = (await r.list({ page: 1 })).items.find((p) => p.author.name === SAMPLE_ACCOUNTS[0].name)!
    expect((await r.get(seedPost.id, MEMBER)).isMine).toBe(true)
    expect(await codeOf(r.remove(seedPost.id, OTHER))).toBe('NOT_AUTHOR')
  })

  it('첨부: 올린 파일과 예시 글의 파일을 내려받을 주소를 준다', async () => {
    const r = repo()
    const file = await r.upload(new File(['x'], '계획.pdf', { type: 'application/pdf' }), MEMBER)
    expect(file).toEqual({ id: file.id, name: '계획.pdf', size: 1 })
    const p = await r.get((await r.create(input({ attachmentIds: [file.id] }), MEMBER)).id, null)
    expect(p.attachments).toEqual([file])
    expect(await codeOf(r.fileUrl(p.attachments[0]))).toBe('OK')
    const seeded = createSampleSeed('2026-11-03', NOW).posts.flatMap((x) => x.attachments)[0]
    expect(await r.fileUrl(seeded)).toBe(seeded.url)
    expect(await codeOf(r.fileUrl({ id: 'nope', name: 'a.pdf', size: 1 }))).toBe('NOT_FOUND')
  })

  it('댓글은 160자까지', async () => {
    const r = repo()
    expect(await codeOf(r.addComment('post-01', '가'.repeat(160), MEMBER))).toBe('OK')
    const long = await rejects(r.addComment('post-01', '가'.repeat(161), MEMBER))
    expect([long.code, long.message]).toEqual(['INVALID', '댓글을 160자 이내로 입력해 주세요.'])
  })

  it('댓글은 작성 순서, 조회수는 들어올 때마다 +1', async () => {
    const r = repo()
    const p = await r.create(input(), MEMBER)
    await r.addComment(p.id, '첫 댓글', OTHER)
    await r.addComment(p.id, '두 번째', NEWBIE)
    await r.addComment(p.id, '글쓴이 답', MEMBER)
    expect((await r.comments(p.id)).map((c) => [c.content, c.author.name, c.byOwner])).toEqual([
      ['첫 댓글', OTHER.name, false],
      ['두 번째', NEWBIE.name, false],
      ['글쓴이 답', MEMBER.name, true],
    ])
    expect(await r.countView?.(p.id)).toBe(1)
    expect(await r.countView?.(p.id)).toBe(2)
    expect((await r.get(p.id, null)).commentCount).toBe(3)
  })
})
