import { describe, expect, it, vi } from 'vitest'
import { AdminRepoError } from '../common/errors'
import { createHttpProjectsRepository } from './httpRepository'
import type { ProjectInput } from './types'

type Reply = [number, unknown]
const ok = (data: unknown, status = 200): Reply => [status, { success: true, data }]
const fail = (status: number, code: string): Reply => [status, { success: false, code, message: '서버의 짧은 말' }]
const row = (n: number, x: object = {}) => ({ projectId: `prj_${n}`, thumbnailUrl: null, title: `예시 프로젝트 ${n}`, cohort: '4', isPublic: false, createdAt: '2026-12-20T10:00:00+09:00', updatedAt: null, updatedBy: null, ...x })
const detail = {
  ...row(1),
  summary: '예시 설명',
  description: null,
  thumbnail: { imageId: 'img_1', imageUrl: 'https://img.example/1.png' },
  images: [
    { imageId: 'img_3', imageUrl: 'https://img.example/3.png', displayOrder: 2 },
    { imageId: 'img_2', imageUrl: 'https://img.example/2.png', displayOrder: 1 },
  ],
  members: ['예시 멤버 01'],
  links: [{ label: 'GitHub', url: 'https://github.com/example/repo' }],
  createdBy: 'user_1',
  updatedAt: '2026-12-21T10:00:00+09:00',
  updatedBy: 'user_2',
}
const input: ProjectInput = { title: '예시', summary: '설명', cohort: '4', thumbnailImageId: 'img_1', description: '', imageIds: ['img_2'], members: [], links: [], isPublic: false }

function setup(reply: (method: string, path: string) => Reply) {
  const calls: { method: string; path: string; auth?: string; type?: string; body?: unknown }[] = []
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>
    const path = decodeURIComponent(url.replace('/api/v1/admin', '').replaceAll('+', ' '))
    calls.push({ method: init.method!, path, auth: headers.Authorization, type: headers['Content-Type'], body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body })
    const [status, json] = reply(init.method!, path)
    return new Response(JSON.stringify(json), { status })
  }) as unknown as typeof fetch
  const onChange = vi.fn()
  return { calls, onChange, repo: createHttpProjectsRepository({ fetcher, getAccessToken: () => 'token-1', onChange }) }
}
const errorOf = async (p: Promise<unknown>) => {
  const e = await p.then(() => null, (x: unknown) => x)
  if (!(e instanceof AdminRepoError)) throw new Error('AdminRepoError 여야 합니다')
  return e
}

describe('프로젝트 관리 http 저장소 (API-PRJ-003~009)', () => {
  it('003 목록: 화면은 1쪽부터, API 는 0쪽부터. 전체는 visibility 를 보내지 않는다', async () => {
    const { repo, calls } = setup(() => ok({ content: [row(1, { thumbnailUrl: 'https://img.example/1.png' }), row(2)], page: 1, size: 20, totalElements: 22, totalPages: 2 }))
    const page = await repo.list({ keyword: ' 예시 ', visibility: 'ALL', page: 2 })
    expect(page).toMatchObject({ total: 22, page: 2, pageSize: 20, totalPages: 2 })
    expect(page.items[0]).toEqual({ id: 'prj_1', title: '예시 프로젝트 1', summary: '', cohort: '4', thumbnailUrl: 'https://img.example/1.png', isPublic: false, createdAt: '2026-12-20T10:00:00+09:00', updatedAt: null })
    await repo.list({ visibility: 'PRIVATE', page: 1, pageSize: 1 })
    expect(calls.map((c) => c.path)).toEqual(['/projects?keyword=예시&page=1&size=20', '/projects?visibility=PRIVATE&page=0&size=1'])
    expect(calls[0].auth).toBe('Bearer token-1')
  })

  it('004 하나: 이미지는 표시 순서대로, 서버의 userId 는 이름처럼 쓰지 않는다', async () => {
    const { repo } = setup(() => ok(detail))
    expect(await repo.get('prj_1')).toEqual({
      id: 'prj_1',
      title: '예시 프로젝트 1',
      summary: '예시 설명',
      description: '',
      cohort: '4',
      thumbnail: { imageId: 'img_1', imageUrl: 'https://img.example/1.png' },
      images: [
        { imageId: 'img_2', imageUrl: 'https://img.example/2.png' },
        { imageId: 'img_3', imageUrl: 'https://img.example/3.png' },
      ],
      members: ['예시 멤버 01'],
      links: [{ label: 'GitHub', url: 'https://github.com/example/repo' }],
      isPublic: false,
      created: { by: null, at: '2026-12-20T10:00:00+09:00' },
      updated: { by: null, at: '2026-12-21T10:00:00+09:00' },
    })
  })

  it('005 이미지: 규칙에 맞는 파일만 multipart 로 보낸다', async () => {
    const { repo, calls, onChange } = setup(() => ok({ imageId: 'img_9', imageUrl: 'https://img.example/9.png' }, 201))
    expect((await errorOf(repo.uploadImage(new File(['x'], 'a.gif', { type: 'image/gif' })))).message).toBe('JPG나 PNG 파일을 선택해 주세요.')
    expect(calls).toHaveLength(0)
    expect(await repo.uploadImage(new File(['x'], 'a.png', { type: 'image/png' }))).toEqual({ imageId: 'img_9', imageUrl: 'https://img.example/9.png' })
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/projects/images', type: undefined })
    expect((calls[0].body as FormData).get('file')).toBeInstanceOf(File)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('006~009 저장 · 공개 전환 · 삭제: 성공하면 목록을 다시 받게 알린다', async () => {
    const { repo, calls, onChange } = setup((method) => (method === 'DELETE' ? ok(null) : method === 'PATCH' ? ok({ projectId: 'prj_1', isPublic: true }) : ok({ projectId: 'prj_1' }, method === 'POST' ? 201 : 200)))
    expect(await repo.create(input)).toEqual({ projectId: 'prj_1' })
    await repo.update('prj_1', input)
    expect(await repo.setVisibility('prj_1', true)).toEqual({ projectId: 'prj_1', isPublic: true })
    await repo.remove('prj_1')
    expect(calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ['POST', '/projects', input],
      ['PUT', '/projects/prj_1', input],
      ['PATCH', '/projects/prj_1/visibility', { isPublic: true }],
      ['DELETE', '/projects/prj_1', undefined],
    ])
    expect(onChange).toHaveBeenCalledTimes(4)
  })

  it('실패: 아는 코드는 화면 문장으로, 알리지 않는다', async () => {
    const cases: [Reply, string, string][] = [
      [fail(404, 'NOT_FOUND'), 'NOT_FOUND', '프로젝트를 찾을 수 없습니다.'],
      [fail(400, 'INVALID_IMAGE_ID'), 'VALIDATION', '사용할 수 없는 이미지가 있습니다. 이미지를 다시 올려 주세요.'],
      [fail(400, 'VALIDATION_FAILED'), 'VALIDATION', '입력한 내용을 확인해 주세요.'],
      [fail(401, 'AUTH_REQUIRED'), 'UNAUTHORIZED', '로그인이 끝났습니다. 다시 로그인해 주세요.'],
      [fail(500, 'INTERNAL_ERROR'), 'NETWORK', '서버의 짧은 말'],
    ]
    for (const [reply, code, message] of cases) {
      const { repo, onChange } = setup(() => reply)
      expect(await errorOf(repo.update('prj_1', input))).toMatchObject({ code, message })
      expect(onChange).not.toHaveBeenCalled()
    }
  })
})
