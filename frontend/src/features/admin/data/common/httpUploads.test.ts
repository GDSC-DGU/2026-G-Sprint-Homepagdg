import { describe, expect, it, vi } from 'vitest'
import { AdminRepoError } from './errors'
import { createHttpUploadRepository } from './httpUploads'
import type { FileRef } from './types'

const saved: FileRef = { fileId: 'file_1', url: '', name: '예시 공지.pdf', type: 'application/pdf', size: 3 }
const pdf = new File(['abc'], '예시 공지.pdf', { type: 'application/pdf' })

function setup(status: number, json: unknown) {
  const calls: { method?: string; url: string; headers: Headers; body: unknown }[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ method: init.method, url, headers: new Headers(init.headers), body: init.body })
    return new Response(JSON.stringify(json), { status })
  }) as unknown as typeof fetch
  const rest = { upload: vi.fn(async () => ({ ...saved, fileId: 'example' })), downloadUrl: vi.fn() }
  return { calls, rest, repo: createHttpUploadRepository({ fetcher, getAccessToken: () => 'token-1' }, rest) }
}
const rejects = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('실패해야 합니다')
    },
    (e: AdminRepoError) => e,
  )

describe('첨부파일 http 저장소 (VITE_ADMIN_BOARDS=live)', () => {
  it('올리기 (BRD-009): 파일 그대로 보내고 Content-Type 은 브라우저에 맡긴다', async () => {
    const { repo, calls } = setup(201, { success: true, data: { fileId: 'file_1', fileName: '예시 공지.pdf', size: 3 } })
    expect(await repo.upload(pdf, 'postAttachment')).toEqual(saved)
    expect([calls[0].method, calls[0].url, calls[0].headers.get('Authorization'), calls[0].headers.get('Content-Type')]).toEqual(['POST', '/api/v1/files', 'Bearer token-1', null])
    expect((calls[0].body as FormData).get('file')).toMatchObject({ name: '예시 공지.pdf', size: 3 })
  })

  it('형식이 다른 파일은 보내지 않고, 게시글 첨부가 아닌 파일은 예시 저장소로 넘긴다', async () => {
    const { repo, calls, rest } = setup(500, {})
    expect(await rejects(repo.upload(new File(['x'], 'a.gif', { type: 'image/gif' }), 'postAttachment'))).toMatchObject({ code: 'VALIDATION', message: 'PDF, JPG, PNG 파일을 선택해 주세요.' })
    await repo.upload(new File(['x'], 'a.png', { type: 'image/png' }), 'projectImage')
    expect(rest.upload).toHaveBeenCalledTimes(1)
    expect(calls).toHaveLength(0)
  })

  it('내려받을 주소 (BRD-010)와 실패 문장', async () => {
    const good = setup(200, { success: true, data: { downloadUrl: 'https://files.example.com/1?sig=1', expiresAt: '2026-12-25T18:35:00+09:00' } })
    expect(await good.repo.downloadUrl(saved)).toBe('https://files.example.com/1?sig=1')
    expect(good.calls[0].url).toBe('/api/v1/files/file_1/download')
    expect(await rejects(setup(404, { success: false, code: 'FILE_NOT_FOUND', message: '서버의 짧은 말' }).repo.downloadUrl(saved))).toMatchObject({ code: 'NOT_FOUND', message: '파일을 찾을 수 없습니다. 글쓴이가 파일을 뺐을 수 있습니다.' })
    expect(await rejects(setup(400, { success: false, code: 'INVALID_FILE', message: '서버의 짧은 말' }).repo.upload(pdf, 'postAttachment'))).toMatchObject({ code: 'VALIDATION', message: '첨부할 수 없는 파일입니다. 10MB 이하의 PDF, JPG, PNG 파일을 선택해 주세요.' })
  })
})
