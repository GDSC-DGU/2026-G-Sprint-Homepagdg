import { TEAMS_ERRORS } from '@/content/teams'
import { AdminRepoError } from './errors'
import { checkFile, FILE_RULES } from './fileRules'
import { COMMON_ERRORS, createAdminCall, inOurWords, seg, type AdminHttpOptions, type KnownErrors } from './http'
import type { UploadRepository } from './uploads'

const KNOWN: KnownErrors = {
  ...COMMON_ERRORS,
  INVALID_FILE: { message: TEAMS_ERRORS.fileRejected },
  FILE_NOT_FOUND: { message: TEAMS_ERRORS.fileGone },
}

/**
 * 게시글 첨부파일을 실제 서버로 (docs/api/openapi.yaml API-BRD-009 · 010, 관리자 전용이 아닌 /v1/files).
 * 프로젝트 이미지 같은 나머지는 서버에 올리는 API 가 아직 없어 rest(예시 저장소)로 넘긴다.
 */
export function createHttpUploadRepository(options: AdminHttpOptions, rest: UploadRepository): UploadRepository {
  const call = inOurWords(createAdminCall(options, '/v1'), KNOWN)
  return {
    upload: async (file, rule) => {
      if (rule !== 'postAttachment') return rest.upload(file, rule)
      const problem = checkFile(file, FILE_RULES[rule])
      if (problem) throw new AdminRepoError('VALIDATION', problem)
      const body = new FormData()
      body.append('file', file)
      const saved = await call<{ fileId: string; fileName: string; size: number }>('POST', '/files', body)
      return { fileId: saved.fileId, url: '', name: saved.fileName, type: file.type, size: saved.size }
    },
    downloadUrl: async (file) => (await call<{ downloadUrl: string }>('GET', `/files/${seg(file.fileId)}/download`)).downloadUrl,
  }
}
