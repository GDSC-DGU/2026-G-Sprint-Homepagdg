import { paginate } from '../data/common/list'
import type { Page } from '../data/common/types'
import type { ApplicationRow, Stage, StageResult } from '../data/recruit/applications'
import { everyApplication } from '../data/recruit/progress'
import type { RecruitRepository } from '../data/recruit/repository'
import { adminPath } from '../screens'

/**
 * 지원자 목록의 상태. 주소에 둔다: ?rid=&stage=interview&result=pending&track=FE&q=&sort=score&page=2&size=50.
 * 상세 화면도 같은 상태로 '이전 지원자 · 다음 지원자'의 순서를 만들고, 돌아올 때 그대로 돌려준다.
 */
export type ResultFilter = 'all' | StageResult
export type ListSort = 'submittedAt' | 'aiScore' | 'name' | 'interviewAt'

export interface ApplicantList {
  stage: Stage
  result: ResultFilter
  track: string
  q: string
  sort: ListSort
}

export const RESULT_PARAM: Record<StageResult, string> = { PENDING: 'pending', PASS: 'pass', FAIL: 'fail' }
const SORT_PARAM: Partial<Record<ListSort, string>> = { aiScore: 'score', name: 'name' }
/** 주소에 적는 값. 처음 값이면 null */
export const sortParam = (sort: ListSort) => SORT_PARAM[sort] ?? null

export const SORTS: Record<Stage, readonly { value: ListSort; label: string }[]> = {
  DOCUMENT: [
    { value: 'submittedAt', label: '최근 지원순' },
    { value: 'aiScore', label: 'AI 점수순' },
    { value: 'name', label: '이름순' },
  ],
  INTERVIEW: [
    { value: 'interviewAt', label: '면접 빠른순' },
    { value: 'name', label: '이름순' },
  ],
}

export function readList(get: (key: string) => string | null): ApplicantList {
  const stage: Stage = get('stage') === 'interview' ? 'INTERVIEW' : 'DOCUMENT'
  const results = Object.keys(RESULT_PARAM) as StageResult[]
  return {
    stage,
    result: results.find((r) => RESULT_PARAM[r] === get('result')) ?? 'all',
    track: get('track') ?? '',
    q: get('q') ?? '',
    sort: SORTS[stage].find((x) => SORT_PARAM[x.value] !== undefined && SORT_PARAM[x.value] === get('sort'))?.value ?? SORTS[stage][0].value,
  }
}

const queryOf = ({ stage, result, track, q, sort }: ApplicantList) => ({
  stage,
  result: result === 'all' ? undefined : result,
  track: track || undefined,
  keyword: q || undefined,
  sort: sort === 'interviewAt' ? ('name' as const) : sort,
})

/** 면접이 빠른 순. 일정이 없는 사람은 맨 앞 (먼저 정해야 해서) */
const byInterview = (a: ApplicationRow, b: ApplicationRow) => (a.interviewAt ? Date.parse(a.interviewAt) : 0) - (b.interviewAt ? Date.parse(b.interviewAt) : 0)

/** 조건에 맞는 지원자 모두, 보이는 순서대로. 목록 API(015)에 면접 시각순이 없어 그 정렬만 화면이 한다 */
export async function allApplicants(repo: RecruitRepository, rid: string, list: ApplicantList): Promise<ApplicationRow[]> {
  const { items } = await everyApplication(repo, rid, queryOf(list))
  return list.sort === 'interviewAt' ? [...items].sort(byInterview) : items
}

export interface ApplicantPage extends Page<ApplicationRow> {
  /** 면접 날마다 몇 명인지 (면접 시각순일 때, 다른 쪽의 사람까지) */
  days?: ReadonlyMap<string, number>
}

/** 묶음 이름의 열쇠: 한국 날짜 'YYYY-MM-DD', 일정이 없으면 '' */
export const dayKey = (r: Pick<ApplicationRow, 'interviewAt'>) => (r.interviewAt ? new Date(Date.parse(r.interviewAt) + 9 * 3_600_000).toISOString().slice(0, 10) : '')

export async function applicantPage(repo: RecruitRepository, rid: string, list: ApplicantList, page: number, pageSize: number): Promise<ApplicantPage> {
  if (list.sort !== 'interviewAt') return repo.listApplications(rid, { ...queryOf(list), page, pageSize })
  const all = await allApplicants(repo, rid, list)
  const days = new Map<string, number>()
  for (const r of all) days.set(dayKey(r), (days.get(dayKey(r)) ?? 0) + 1)
  return { ...paginate(all, { page, pageSize }), days }
}

// ── 상세 화면과 주고받는 것 ──

/** 상세로 갈 때 넘기는 것. 새로고침해도 남는다 (history state) */
export interface ApplicantLink {
  /** 보던 목록의 주소 뒷부분 */
  list?: string
  /** 열자마자 이메일 수정 팝업 (메일을 보내지 못한 지원자에서 왔을 때) */
  email?: boolean
}

export const applicantsHref = (list?: string) => (list ? `${adminPath.applicants}?${list}` : adminPath.applicants)

/** '/admin/recruit/applicants/ap-01' → 'ap-01' (useParams 를 쓰면 공개 페이지 공통 파일이 커져서 주소에서 직접 읽는다) */
export function applicantIdFromPath(pathname: string): string | null {
  const m = /^\/admin\/recruit\/applicants\/([^/?#]+)\/?$/.exec(pathname)
  if (!m) return null
  try {
    return decodeURIComponent(m[1])
  } catch {
    return null
  }
}
