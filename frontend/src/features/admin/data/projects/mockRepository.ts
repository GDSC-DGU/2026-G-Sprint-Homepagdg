import { AdminRepoError } from '../common/errors'
import { checkFile, FILE_RULES } from '../common/fileRules'
import { byNewest, matchesQuery, newId, paginate } from '../common/list'
import { isHttpUrl } from '../common/mask'
import { isoNow, requireActor, respond, type MockContext } from '../common/mockContext'
import type { ProjectsRepository } from './repository'
import type { AdminProject, ProjectImage, ProjectInput, ProjectRow, StoredProject } from './types'

/** 한 줄 설명 최대 글자 수 (F-PRJ-003 1, API-PRJ-006) */
export const PROJECT_SUMMARY_MAX = 60
/** 추가 이미지 최대 장수 (API-PRJ-006 imageIds) */
export const PROJECT_IMAGE_MAX = 5
/** 관리자 목록 페이지당 개수 (API-PRJ-003 size 기본값) */
export const PROJECT_PAGE_SIZE = 20

const URL_ERROR = 'https://로 시작하는 전체 주소를 입력해 주세요.'

/**
 * 등록 · 수정 입력 확인 (F-PRJ-003, API-PRJ-006 · 007). 칸별 오류 문구, 없으면 빈 객체.
 * 링크는 줄마다 'links.0.label' · 'links.0.url' 처럼 칸 이름을 준다.
 */
export function validateProjectInput(input: ProjectInput): Record<string, string> {
  const e: Record<string, string> = {}
  if (!input.thumbnailImageId) e.thumbnail = '대표 이미지를 선택해 주세요.'
  if (!input.title.trim()) e.title = '프로젝트 이름을 입력해 주세요.'
  if (!input.summary.trim()) e.summary = '한 줄 설명을 입력해 주세요.'
  else if (input.summary.trim().length > PROJECT_SUMMARY_MAX) e.summary = `한 줄 설명을 ${PROJECT_SUMMARY_MAX}자 이내로 입력해 주세요.`
  if (!input.cohort.trim()) e.cohort = '기수를 선택해 주세요.'
  if (input.imageIds.length > PROJECT_IMAGE_MAX) e.images = `추가 이미지는 ${PROJECT_IMAGE_MAX}장까지 추가할 수 있습니다.`
  input.links.forEach((l, i) => {
    if (!l.label.trim()) e[`links.${i}.label`] = '링크 이름을 입력해 주세요.'
    if (!isHttpUrl(l.url.trim())) e[`links.${i}.url`] = URL_ERROR
  })
  return e
}

/** 저장할 모양으로 다듬기: 앞뒤 공백, 빈 팀원 이름 빼기 */
export function normalizeProjectInput(input: ProjectInput): ProjectInput {
  return {
    ...input,
    title: input.title.trim(),
    summary: input.summary.trim(),
    cohort: input.cohort.trim(),
    description: input.description.trim(),
    members: input.members.map((m) => m.trim()).filter(Boolean),
    links: input.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })),
  }
}

const toRow = (p: StoredProject): ProjectRow => ({
  id: p.id,
  title: p.title,
  summary: p.summary,
  cohort: p.cohort,
  thumbnailUrl: p.thumbnail?.imageUrl ?? null,
  isPublic: p.isPublic,
  createdAt: p.createdAtUnknown ? null : p.createdAt,
  updatedAt: p.updated?.at ?? null,
})
const toProject = ({ no: _no, createdAt: _at, createdAtUnknown, deleted: _deleted, ...p }: StoredProject): AdminProject => ({ ...p, created: createdAtUnknown ? null : p.created })

/** 프로젝트 예시 저장소 (store 의 projects 칸). 주인: 2단계 프로젝트 담당 */
export function createMockProjectsRepository(ctx: MockContext): ProjectsRepository {
  const all = () => ctx.store.get('projects').projects
  const find = (id: string) => {
    const p = all().find((x) => x.id === id && !x.deleted)
    if (!p) throw new AdminRepoError('NOT_FOUND', '프로젝트를 찾을 수 없습니다.')
    return p
  }
  /** 칸 확인 + 이미지 id 를 올린 파일(또는 이미 붙어 있던 이미지)로 바꾸기 */
  const check = (input: ProjectInput, keep: ProjectImage[] = []) => {
    const fields = validateProjectInput(input)
    if (Object.keys(fields).length) throw new AdminRepoError('VALIDATION', '입력한 내용을 확인해 주세요.', { fields })
    const clean = normalizeProjectInput(input)
    /** 올린 적 없는 이미지 id (API-PRJ-006 INVALID_IMAGE_ID) */
    const image = (id: string, field: 'thumbnail' | 'images'): ProjectImage => {
      const f = ctx.files.get(id)
      if (f) return { imageId: f.fileId, imageUrl: f.url }
      const old = keep.find((x) => x.imageId === id)
      if (old) return old
      throw new AdminRepoError('VALIDATION', '사용할 수 없는 이미지입니다.', { fields: { [field]: '사용할 수 없는 이미지입니다. 다시 올려 주세요.' } })
    }
    const { thumbnailImageId, imageIds, ...rest } = clean
    return { ...rest, thumbnail: image(thumbnailImageId, 'thumbnail'), images: imageIds.map((id) => image(id, 'images')) }
  }
  const touch = (id: string, fields: Partial<StoredProject>) => {
    const updated = { by: requireActor(ctx), at: isoNow(ctx) }
    ctx.store.set('projects', (s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, ...fields, updated } : p)) }))
  }

  return {
    list: ({ keyword, visibility = 'ALL', ...page }) =>
      respond(() => {
        const found = paginate(
          all()
            .filter((p) => !p.deleted && matchesQuery(keyword, [p.title, p.summary]))
            .filter((p) => visibility === 'ALL' || p.isPublic === (visibility === 'PUBLIC'))
            // 최신 등록순 (같은 시각이면 나중 번호가 위)
            .sort((a, b) => byNewest<StoredProject>((p) => p.createdAt)(a, b) || b.no - a.no),
          { pageSize: PROJECT_PAGE_SIZE, ...page },
        )
        return { ...found, items: found.items.map(toRow) }
      }),

    get: (id) => respond(() => toProject(find(id))),

    uploadImage: (file) =>
      respond(() => {
        requireActor(ctx)
        const problem = checkFile(file, FILE_RULES.projectImage)
        if (problem) throw new AdminRepoError('VALIDATION', problem)
        const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
        const fileId = newId('img')
        ctx.files.set(fileId, { fileId, url, name: file.name, type: file.type, size: file.size })
        return { imageId: fileId, imageUrl: url }
      }),

    create: (input) =>
      respond(() => {
        const actor = requireActor(ctx)
        const fields = check(input)
        const at = isoNow(ctx)
        const project: StoredProject = {
          ...fields,
          id: newId('project'),
          no: Math.max(0, ...all().map((p) => p.no)) + 1,
          createdAt: at,
          created: { by: actor, at },
          updated: null,
          deleted: null,
        }
        ctx.store.set('projects', (s) => ({ projects: [...s.projects, project] }))
        return { projectId: project.id }
      }),

    update: (id, input) =>
      respond(() => {
        requireActor(ctx)
        const p = find(id)
        touch(id, check(input, [...(p.thumbnail ? [p.thumbnail] : []), ...p.images]))
        return { projectId: id }
      }),

    setVisibility: (id, isPublic) =>
      respond(() => {
        requireActor(ctx)
        find(id)
        touch(id, { isPublic })
        return { projectId: id, isPublic }
      }),

    remove: (id) =>
      respond(() => {
        // 실제로 지우지 않고 삭제 상태로 (누가 · 언제, F-PRJ-003 4 · 5)
        const stamp = { by: requireActor(ctx), at: isoNow(ctx) }
        find(id)
        ctx.store.set('projects', (s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, deleted: stamp } : p)) }))
      }),
  }
}
