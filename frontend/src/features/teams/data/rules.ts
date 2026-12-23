import { TEAMS_ERRORS, TEAMS_LIST, TEAMS_POST } from '@/content/teams'
import { fill } from '@/features/home/homeData'
import { daysUntil, dotDate, isYmd } from '@/lib/date'
import { RECRUIT_STATUSES, SORTS, TEAMS_CATEGORIES, TEAM_PARTS, type Author, type ListQuery, type PostInput, type RecruitStatus, type SortId, type TeamPartId, type TeamsCategory, type Ymd } from './types'

/**
 * 팀원 찾기 규칙 (화면 · 예시 저장소가 같이 쓴다. 서버도 같은 규칙으로 막아야 한다).
 * 명세: P-TEM-001 · 002 · 003, P-COM-03. '미정'으로 적힌 값은 명세의 예시 값을 쓴다.
 */

/** 한 쪽에 10개 (F-TEM-001 1) */
export const PAGE_SIZE = 10
/** 첨부: PDF · JPG · PNG, 파일당 10MB, 글마다 최대 2개 (API-BRD-003 · 004 attachmentIds maxItems 2) */
export const FILE_MAX = 2
export const FILE_MAX_BYTES = 10 * 1024 * 1024
export const FILE_TYPES: Readonly<Record<string, string>> = { 'application/pdf': 'PDF', 'image/jpeg': 'JPG', 'image/png': 'PNG' }
export const FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'
/**
 * 길이 제한 (글자 수). API 명세(BRD-003 · 004 · 008)는 UTF-8 바이트로 센다: 제목 300 · 내용 3000 · 댓글 500byte.
 * 한 글자는 길어야 3byte 라서(이모지는 두 글자로 세고 4byte) 이 글자 수를 지키면 바이트 제한도 늘 지킨다.
 */
export const TITLE_MAX = 100
export const CONTENT_MAX = 1000
export const COMMENT_MAX = 160

/** 칸 아래 숫자에 쓰는 글자 수 (앞뒤 빈칸은 저장할 때 빠지므로 세지 않는다) */
export const countOf = (text: string) => text.trim().length

/** 댓글 확인. 괜찮으면 null */
export function commentError(text: string): string | null {
  const n = countOf(text)
  if (!n) return TEAMS_ERRORS.comment
  return n > COMMENT_MAX ? fill(TEAMS_ERRORS.commentLong, { max: COMMENT_MAX }) : null
}

/** 모집 인원 고르기 (1 ~ 20명) */
export const HEADCOUNT_MAX = 20
export const isCategory = (s: string | null): s is TeamsCategory => (TEAMS_CATEGORIES as readonly string[]).includes(s ?? '')
export const isStatus = (s: string | null): s is RecruitStatus => (RECRUIT_STATUSES as readonly string[]).includes(s ?? '')
export const isPart = (s: string | null): s is TeamPartId => TEAM_PARTS.some((p) => p.id === s)
export const partShort = (id: TeamPartId) => TEAM_PARTS.find((p) => p.id === id)?.short ?? id
export const isSort = (s: string | null): s is Exclude<SortId, 'latest'> => s !== 'latest' && SORTS.some((x) => x.id === s)

/** 모집 상태: 작성자가 마감했거나, 마감일이 지났으면(마감일 다음 날 0시) 마감 */
export function statusOf(endDate: Ymd, closedByAuthor: boolean, today: Ymd): RecruitStatus {
  return closedByAuthor || daysUntil(endDate, today) < 0 ? '마감' : '모집중'
}

/** '김민준 4기'. 기수를 모르면 이름만 */
export const authorLabel = (a: Author) => (a.generation ? `${a.name} ${a.generation}기` : a.name)

/** 'Frontend, Backend' (정한 순서대로). 고르지 않았으면 '파트 무관' */
export const partsLabel = (parts: readonly TeamPartId[]) => TEAM_PARTS.filter((p) => parts.includes(p.id)).map((p) => p.short).join(', ') || TEAMS_LIST.anyPart

/** 연락 링크 칸에 적은 것 → 저장할 주소. https:// 를 안 적었으면 붙인다. 비어 있으면 null */
export function toContactUrl(typed: string): string | null {
  const t = typed.trim()
  if (!t) return null
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`
}

/** 연락 링크: http(s) 주소만 (javascript: 등은 받지 않는다) */
export function contactUrlError(s: string): string | null {
  try {
    const u = new URL(s.trim())
    const ok = (u.protocol === 'https:' || u.protocol === 'http:') && /[^.]\.[^.]/.test(u.hostname) && !u.username
    return ok ? null : TEAMS_ERRORS.contact
  } catch {
    return TEAMS_ERRORS.contact
  }
}

/** 예시 글의 연락 링크 ('…/example'): 실제 채팅방이 아니라서 열지 않고 예시라고 알린다 */
export const isExampleLink = (url: string) => /\/example\/?$/.test(url)

export type FieldErrors = Partial<Record<keyof PostInput | 'status', string>>

/** 글 입력 확인 (분류 · 제목 · 기간 · 내용 필수, 마감일 ≥ 시작일). 빈 객체면 통과 */
export function validatePost(input: PostInput): FieldErrors {
  const e: FieldErrors = {}
  if (!isCategory(input.category)) e.category = TEAMS_ERRORS.category
  const title = countOf(input.title)
  if (!title) e.title = TEAMS_ERRORS.title
  else if (title > TITLE_MAX) e.title = fill(TEAMS_ERRORS.titleLong, { max: TITLE_MAX })
  const content = countOf(input.content)
  if (!content) e.content = TEAMS_ERRORS.content
  else if (content > CONTENT_MAX) e.content = fill(TEAMS_ERRORS.contentLong, { max: CONTENT_MAX.toLocaleString() })
  if (!isYmd(input.startDate)) e.startDate = TEAMS_ERRORS.start
  if (!isYmd(input.endDate)) e.endDate = TEAMS_ERRORS.end
  else if (isYmd(input.startDate) && daysUntil(input.endDate, input.startDate) < 0) e.endDate = TEAMS_ERRORS.endBeforeStart
  if (input.headcount !== null && (!Number.isInteger(input.headcount) || input.headcount < 1 || input.headcount > HEADCOUNT_MAX)) e.headcount = TEAMS_ERRORS.people
  if (input.parts.some((p) => !isPart(p))) e.parts = TEAMS_ERRORS.parts
  const urlError = input.contactUrl ? contactUrlError(input.contactUrl) : null
  if (urlError) e.contactUrl = urlError
  if (input.attachmentIds.length > FILE_MAX) e.attachmentIds = fill(TEAMS_ERRORS.files, { max: FILE_MAX })
  return e
}

/** 수정에서 '모집 중'으로 되돌리기: 마감일이 오늘이거나 그 뒤여야 한다 (F-TEM-002 4) */
export function reopenError(endDate: Ymd, today: Ymd): string | null {
  return daysUntil(endDate, today) < 0 ? TEAMS_ERRORS.reopen : null
}

/** 첨부파일 하나 확인 */
export function fileError(file: { name: string; type: string; size: number }): string | null {
  const type = file.type || guessType(file.name)
  if (!FILE_TYPES[type]) return fill(TEAMS_ERRORS.fileType, { file: file.name })
  if (file.size > FILE_MAX_BYTES) return fill(TEAMS_ERRORS.fileSize, { file: file.name })
  return null
}

export function guessType(name: string): string {
  const ext = name.toLowerCase().split('.').pop()
  return ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ''
}

/** 1.2MB · 320KB */
export function sizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')}MB`
  return `${Math.max(1, Math.round(bytes / 1024))}KB`
}

/** ISO 시각 → 한국 날짜 */
const kstYmd = (iso: string): Ymd => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(iso))
/** 쓴 날: '2026.12.5' (시각에 마우스를 올리면 보인다) */
export const dayOf = (iso: string) => dotDate(kstYmd(iso))
/** '12.5'. 올해가 아니면 '2025.12.5' */
const shortDay = (ymd: Ymd, today: Ymd) => (ymd.slice(0, 4) === today.slice(0, 4) ? dotDate(ymd).slice(5) : dotDate(ymd))

/** 모집 기간: '12.23~12.30', 해가 다르면 '2026.12.23~2027.1.6', 하루면 '12.23 하루' */
export function periodLabel(start: Ymd, end: Ymd, today: Ymd): string {
  if (start === end) return fill(TEAMS_POST.oneDay, { day: shortDay(start, today) })
  if (start.slice(0, 4) !== end.slice(0, 4)) return `${dotDate(start)}~${dotDate(end)}`
  return `${shortDay(start, today)}~${dotDate(end).slice(5)}`
}

/** 목록 주소 ?cat=스터디&status=모집중&part=frontend&q=…&page=2 ↔ ListQuery (뒤로 가기 · 목록으로 돌아올 때 그대로) */
export function parseListParams(p: URLSearchParams): ListQuery {
  const cat = p.get('cat')
  const status = p.get('status')
  const part = p.get('part')
  const page = Number(p.get('page'))
  return {
    ...(isCategory(cat) ? { category: cat } : {}),
    ...(isStatus(status) ? { status } : {}),
    ...(isPart(part) ? { part } : {}),
    ...(p.get('q')?.trim() ? { q: p.get('q')!.trim() } : {}),
    ...(isSort(p.get('sort')) ? { sort: p.get('sort') as Exclude<SortId, 'latest'> } : {}),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

export function listSearch(q: ListQuery): string {
  const p = new URLSearchParams()
  if (q.category) p.set('cat', q.category)
  if (q.status) p.set('status', q.status)
  if (q.part) p.set('part', q.part)
  if (q.q) p.set('q', q.q)
  if (q.sort) p.set('sort', q.sort)
  if (q.page > 1) p.set('page', String(q.page))
  const s = p.toString()
  return s ? `?${s}` : ''
}

/** 쪽 번호 줄: 지금 쪽을 가운데 두고 최대 5개 */
export function pageWindow(page: number, pageCount: number, size = 5): number[] {
  const n = Math.min(size, pageCount)
  const start = Math.min(Math.max(1, page - Math.floor(n / 2)), Math.max(1, pageCount - n + 1))
  return Array.from({ length: n }, (_, i) => start + i)
}

/** 마감까지 남은 날: '오늘 마감' · 'D-3'. 마감된 글은 null (관리자 목록. 공개 화면은 dueBadge) */
export function deadlineLabel(endDate: Ymd, status: RecruitStatus, today: Ymd): string | null {
  if (status === '마감') return null
  const n = daysUntil(endDate, today)
  if (n < 0) return null
  return n === 0 ? '오늘 마감' : `D-${n}`
}

/** 마감 임박 (3일 안) */
export const closingSoon = (endDate: Ymd, status: RecruitStatus, today: Ymd) => status === '모집중' && daysUntil(endDate, today) >= 0 && daysUntil(endDate, today) <= 3

export interface DueBadge {
  label: string
  tone: 'closed' | 'today' | 'soon' | 'open'
}
/** 글 앞의 배지: 마감(회색) · 오늘 마감(빨강) · N일 남음(3일 안이면 노랑, 아니면 초록) */
export function dueBadge(endDate: Ymd, status: RecruitStatus, today: Ymd): DueBadge {
  const n = daysUntil(endDate, today)
  if (status === '마감' || n < 0) return { label: '마감', tone: 'closed' }
  if (n === 0) return { label: '오늘 마감', tone: 'today' }
  return { label: `${n}일 남음`, tone: n <= 3 ? 'soon' : 'open' }
}

/** 새 글 (24시간 안) */
export const isNew = (createdAt: string, now: number) => now - Date.parse(createdAt) < 24 * 3_600_000

/** '방금 전' · '12분 전' · '3시간 전' · 어제 이전은 날짜 */
export function timeAgo(iso: string, now: number): string {
  const min = Math.floor((now - Date.parse(iso)) / 60_000)
  if (min < 1) return '방금 전'
  if (min < 60) return `${min}분 전`
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`
  return shortDay(kstYmd(iso), kstYmd(new Date(now).toISOString()))
}

/** 연락 링크 이름: 오픈채팅 · 디스코드 · 그 밖에는 주소 */
export function contactLabel(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    if (host === 'open.kakao.com') return '오픈채팅'
    if (host === 'discord.gg' || host.endsWith('discord.com')) return '디스코드'
    if (host === 'forms.gle' || host === 'docs.google.com') return '구글 폼'
    return host
  } catch {
    return url
  }
}

/** '로' · '으로': 끝 글자에 받침이 있으면 '으로' (ㄹ 받침은 '로') */
export function withRo(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  if (code < 0 || code > 11171) return `${word}(으)로`
  const jong = code % 28
  return `${word}${jong === 0 || jong === 8 ? '로' : '으로'}`
}

/** 연락 버튼 글: '오픈채팅으로 연락하기' · '디스코드로 연락하기' · 모르는 주소는 '연락 링크 열기' */
export function contactAction(url: string): string {
  const label = contactLabel(url)
  return /[가-힣]$/.test(label) ? fill(TEAMS_POST.contactBy, { by: withRo(label) }) : TEAMS_POST.contact
}

/** 이름 동그라미 글자: 이름 뒤 두 글자 ('김민준' → '민준') */
export const initials = (name: string) => [...name].slice(-2).join('')

/** 글 본문 한 덩어리: 이어진 문장(p)이나 '- '로 시작하는 줄 묶음(ul). gap 은 앞에 빈 줄이 있었는지 */
export interface BodyBlock {
  kind: 'p' | 'ul'
  lines: string[]
  gap: boolean
}
/** 일반 텍스트 본문을 문단과 목록으로 나눈다 */
export function bodyBlocks(content: string): BodyBlock[] {
  const out: BodyBlock[] = []
  let gap = false
  for (const raw of content.split('\n')) {
    const line = raw.trimEnd()
    if (!line.trim()) {
      gap = out.length > 0
      continue
    }
    const kind = /^\s*- /.test(line) ? 'ul' : 'p'
    const last = out.at(-1)
    const text = kind === 'ul' ? line.replace(/^\s*- /, '') : line
    if (last && !gap && last.kind === kind) last.lines.push(text)
    else out.push({ kind, lines: [text], gap })
    gap = false
  }
  return out
}

/** 목록 한 줄에 보일 본문: 검색 중이면 찾은 말이 든 줄, 아니면 첫 줄 */
export function lineOf(content: string, words: readonly string[]): string {
  const all = content.split('\n').map((l) => l.replace(/^\s*- /, '').trim()).filter(Boolean)
  return all.find((l) => words.some((w) => l.toLowerCase().includes(w))) ?? all[0] ?? ''
}
