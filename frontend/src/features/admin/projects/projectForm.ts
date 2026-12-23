import { ADMIN_SAMPLE } from '../sample'
import { GENERATIONS } from '@/content'
import { PROJECT_IMAGE_MAX, PROJECT_PAGE_SIZE, PROJECT_SUMMARY_MAX, normalizeProjectInput, validateProjectInput } from '../data/projects/mockRepository'
import type { AdminProject, ProjectImage, ProjectInput, ProjectLink } from '../data/projects/types'

/**
 * 프로젝트 등록 · 수정 폼 (P-APJ-02, F-PRJ-003) 의 화면 밖 계산. 테스트: projectForm.test.ts
 * 입력 칸은 글자로 들고 있다가 저장할 때 API 모양(ProjectInput, API-PRJ-006 · 007)으로 바꾼다.
 */
export interface ProjectDraft {
  thumbnail: ProjectImage | null
  title: string
  summary: string
  /** 고른 기수 ('' = 고르지 않음). 정수 기수만 */
  cohort: string
  description: string
  /** 추가 이미지 (순서 = 표시 순서) */
  images: ProjectImage[]
  /** 팀원 (쉼표로 구분한 한 칸) */
  members: string
  /** 링크 줄. 이름 · 주소가 둘 다 빈 줄은 보내지 않는다 */
  links: ProjectLink[]
  isPublic: boolean
}

/** 새 프로젝트: 링크는 빈 줄 하나로 시작(안 채우면 보내지 않음), 공개 여부 기본 비공개 (API-PRJ-006 isPublic 기본 false) */
export const emptyProjectDraft = (): ProjectDraft => ({ thumbnail: null, title: '', summary: '', cohort: '', description: '', images: [], members: '', links: [{ label: '', url: '' }], isPublic: false })

/** 주소 끝 파일 이름 ('/project-images/agriguard.webp' → 'agriguard.webp'). 예시 그림(data URL)은 '예시 이미지' */
export function fileNameOf(url: string): string {
  if (url.startsWith('data:')) return ADMIN_SAMPLE ? '예시 이미지' : '이미지'
  if (url.startsWith('blob:')) return '올린 이미지'
  const last = url.split(/[?#]/)[0].split('/').filter(Boolean).at(-1)
  return last ? decodeURIComponent(last) : '이미지'
}

/** 수정 모드: 저장된 프로젝트(API-PRJ-004) → 입력 칸 */
export function draftFromProject(p: AdminProject): ProjectDraft {
  return {
    thumbnail: p.thumbnail,
    title: p.title,
    summary: p.summary,
    cohort: p.cohort ?? '',
    description: p.description,
    images: p.images,
    members: p.members.join(', '),
    links: p.links,
    isPublic: p.isPublic,
  }
}

const blankLink = (l: ProjectLink) => !l.label.trim() && !l.url.trim()

/** 입력 칸 → API-PRJ-006 · 007 요청 */
export function toProjectInput(d: ProjectDraft): ProjectInput {
  return normalizeProjectInput({
    title: d.title,
    summary: d.summary,
    cohort: d.cohort,
    thumbnailImageId: d.thumbnail?.imageId ?? '',
    description: d.description,
    imageIds: d.images.map((i) => i.imageId),
    members: d.members.split(/[,\n]/),
    links: d.links.filter((l) => !blankLink(l)),
    isPublic: d.isPublic,
  })
}

/**
 * 저장소 · 서버가 준 칸별 오류를 화면 칸에 맞춘다. 링크 오류의 줄 번호는 빈 줄을 뺀 순서라
 * 화면의 줄 번호로 바꾼다 (빈 줄이 앞에 있으면 'links.0.url' 이 화면의 둘째 줄일 수 있다).
 */
export function linkErrorsOnScreen(d: ProjectDraft, errors: Record<string, string>): Record<string, string> {
  const shown = d.links.map((l, i) => (blankLink(l) ? -1 : i)).filter((i) => i >= 0)
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(errors)) {
    const m = /^links\.(\d+)\.(label|url)$/.exec(k)
    const row = m ? shown[Number(m[1])] : undefined
    out[m && row !== undefined ? `links.${row}.${m[2]}` : k] = v
  }
  return out
}

/** 칸별 오류 (예시 저장소 · 서버와 같은 규칙) */
export function validateProjectDraft(d: ProjectDraft): Record<string, string> {
  return linkErrorsOnScreen(d, validateProjectInput(toProjectInput(d)))
}

/** 바뀐 것이 있는지 ([취소] 전에 물을지) */
export function draftChanged(a: ProjectDraft, b: ProjectDraft): boolean {
  return JSON.stringify(a) !== JSON.stringify(b)
}

/** 추가 이미지 순서 바꾸기 (끌어 놓기 · [앞으로] [뒤로]) */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list]
  const next = [...list]
  const [x] = next.splice(from, 1)
  next.splice(to, 0, x)
  return next
}

/** 기수 고르기, 최신 기수부터 (기수 연혁 src/content/generations.json). 프로젝트 기수는 정수 기수만 (2026-12-14 결정). 후기 기수 칸도 같이 쓴다 */
export const GENERATION_OPTIONS = [...GENERATIONS].sort((a, b) => b.n - a.n).map((g) => ({ value: String(g.n), label: `${g.n}기` }))

export { PROJECT_IMAGE_MAX, PROJECT_PAGE_SIZE, PROJECT_SUMMARY_MAX }
