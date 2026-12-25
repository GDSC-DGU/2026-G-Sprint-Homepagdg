import { AdminRepoError } from '../common/errors'
import { checkFile, FILE_RULES } from '../common/fileRules'
import { COMMON_ERRORS, createAdminCall, inOurWords, seg, type AdminHttpOptions, type KnownErrors } from '../common/http'
import { getPage } from '../common/httpPages'
import { PROJECT_PAGE_SIZE } from './mockRepository'
import type { ProjectsRepository } from './repository'
import type { AdminProject, ProjectImage, ProjectLink, ProjectRow } from './types'

/**
 * 프로젝트 관리 저장소의 실제 서버 구현 (VITE_ADMIN_PROJECTS=live). 명세: docs/api/openapi.yaml PRJ-003~009.
 * 부르는 방법(주소 · 로그인 · 실패 알리기)은 common/http.ts.
 * - 서버가 주는 등록 · 수정한 사람은 이름이 아니라 userId 라 화면에 적지 않는다 (by: null)
 * - 목록 응답에는 한 줄 설명이 없다. 서버가 주기 시작하면 그대로 보인다
 */
export interface HttpProjectsOptions extends AdminHttpOptions {
  /** 저장 · 삭제가 성공한 뒤 (화면이 목록을 다시 받게) */
  onChange?: () => void
}

interface RowDto {
  projectId: string
  thumbnailUrl: string | null
  title: string
  summary?: string | null
  cohort: string | null
  isPublic: boolean
  createdAt: string | null
  updatedAt: string | null
}
interface DetailDto {
  projectId: string
  title: string
  summary: string | null
  description: string | null
  cohort: string | null
  thumbnail: ProjectImage | null
  images: (ProjectImage & { displayOrder: number })[]
  members: string[]
  links: ProjectLink[]
  isPublic: boolean
  createdAt: string | null
  updatedAt: string | null
}

const KNOWN: KnownErrors = {
  ...COMMON_ERRORS,
  VALIDATION_FAILED: { message: '입력한 내용을 확인해 주세요.' },
  VALIDATION_ERROR: { message: '입력한 내용을 확인해 주세요.' },
  NOT_FOUND: { message: '프로젝트를 찾을 수 없습니다.' },
  INVALID_IMAGE_ID: { message: '사용할 수 없는 이미지가 있습니다. 이미지를 다시 올려 주세요.' },
  IMAGE_SIZE_EXCEEDED: { message: FILE_RULES.projectImage.message },
  INVALID_IMAGE_TYPE: { message: FILE_RULES.projectImage.typeMessage },
}

const toRow = (p: RowDto): ProjectRow => ({
  id: p.projectId,
  title: p.title,
  summary: p.summary ?? '',
  cohort: p.cohort,
  thumbnailUrl: p.thumbnailUrl,
  isPublic: p.isPublic,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
})

const toProject = (p: DetailDto): AdminProject => ({
  id: p.projectId,
  thumbnail: p.thumbnail && { imageId: p.thumbnail.imageId, imageUrl: p.thumbnail.imageUrl },
  title: p.title,
  summary: p.summary ?? '',
  description: p.description ?? '',
  cohort: p.cohort,
  images: [...p.images].sort((a, b) => a.displayOrder - b.displayOrder).map(({ imageId, imageUrl }) => ({ imageId, imageUrl })),
  members: p.members,
  links: p.links,
  isPublic: p.isPublic,
  created: p.createdAt === null ? null : { by: null, at: p.createdAt },
  updated: p.updatedAt === null ? null : { by: null, at: p.updatedAt },
})

export function createHttpProjectsRepository({ onChange, ...options }: HttpProjectsOptions): ProjectsRepository {
  const call = inOurWords(createAdminCall(options), KNOWN)
  const change = async <T>(run: Promise<T>): Promise<T> => {
    const v = await run
    onChange?.()
    return v
  }

  return {
    list: ({ keyword, visibility, page, pageSize = PROJECT_PAGE_SIZE }) =>
      getPage<RowDto, ProjectRow>(call, '/projects', { keyword: keyword?.trim(), visibility: visibility === 'ALL' ? undefined : visibility }, { page, pageSize }, toRow),
    get: async (projectId) => toProject(await call<DetailDto>('GET', `/projects/${seg(projectId)}`)),
    uploadImage: async (file) => {
      const problem = checkFile(file, FILE_RULES.projectImage)
      if (problem) throw new AdminRepoError('VALIDATION', problem)
      const body = new FormData()
      body.append('file', file)
      const { imageId, imageUrl } = await call<ProjectImage>('POST', '/projects/images', body)
      return { imageId, imageUrl }
    },
    create: (input) => change(call<{ projectId: string }>('POST', '/projects', input)),
    update: (projectId, input) => change(call<{ projectId: string }>('PUT', `/projects/${seg(projectId)}`, input)),
    setVisibility: (projectId, isPublic) => change(call<{ projectId: string; isPublic: boolean }>('PATCH', `/projects/${seg(projectId)}/visibility`, { isPublic })),
    remove: async (projectId) => {
      await change(call<null>('DELETE', `/projects/${seg(projectId)}`))
    },
  }
}
