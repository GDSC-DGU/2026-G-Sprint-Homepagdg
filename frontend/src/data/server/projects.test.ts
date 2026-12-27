import { describe, expect, it } from 'vitest'
import { isPublicProject, PROJECTS } from '@/content'
import { createSnapshotRepositories } from '@/data/snapshot/snapshotRepositories'
import { generationTabs } from '@/features/pages/projects/generations'
import { createServerProjects } from './projects'

const row = (n: number, x: object = {}) => ({ projectId: `prj_${n}`, thumbnailUrl: `https://img.example/${n}.png`, title: `예시 프로젝트 ${n}`, summary: `예시 한 줄 ${n}`, cohort: '4', ...x })
const detail = {
  ...row(1),
  description: ' 예시 상세 설명 ',
  images: [
    { imageUrl: 'https://img.example/b.png', displayOrder: 2 },
    { imageUrl: 'https://img.example/a.png', displayOrder: 1 },
  ],
  members: ['예시 멤버 01'],
  links: [
    { label: 'GitHub', url: 'https://github.com/example/repo' },
    { label: '이상한 주소', url: 'javascript:alert(1)' },
  ],
}

function server(reply: (path: string) => [number, unknown]) {
  const paths: string[] = []
  const fetcher = (async (url: string) => {
    paths.push(url)
    const [status, json] = reply(url)
    return new Response(JSON.stringify(json), { status })
  }) as unknown as typeof fetch
  return { paths, api: createServerProjects('/api', fetcher) }
}
const ok = (data: unknown): [number, unknown] => [200, { success: true, data }]

describe('관리자에서 등록한 프로젝트 (API-PRJ-001 · 002)', () => {
  it('목록: 모든 쪽을 받아 카드에 필요한 모양으로', async () => {
    const { api, paths } = server((url) => ok({ content: url.includes('page=0') ? [row(2)] : [row(1, { thumbnailUrl: null, summary: null, cohort: null })], totalPages: 2 }))
    const list = await api.list()
    expect(paths).toEqual(['/api/v1/projects?page=0&size=50', '/api/v1/projects?page=1&size=50'])
    expect(list[0]).toMatchObject({ id: 'prj_2', name: '예시 프로젝트 2', tagline: '예시 한 줄 2', generation: 4, year: 2026, program: '', status: 'done', registered: true, cover: { src: 'https://img.example/2.png' } })
    expect(list[1]).not.toHaveProperty('cover')
    expect(list[1]).not.toHaveProperty('generation')
    expect(list.every(isPublicProject)).toBe(true)
  })

  it('하나: 이미지는 표시 순서대로, 웹 주소가 아닌 링크는 뺀다. 404 는 null, 다른 실패는 오류', async () => {
    expect(await server(() => ok(detail)).api.get('prj_1')).toMatchObject({
      detail: '예시 상세 설명',
      images: [{ src: 'https://img.example/a.png', alt: '예시 프로젝트 1 이미지 1' }, { src: 'https://img.example/b.png' }],
      members: ['예시 멤버 01'],
      links: [{ label: 'GitHub', url: 'https://github.com/example/repo' }],
    })
    expect(await server(() => [404, { success: false, code: 'NOT_FOUND' }]).api.get('nope')).toBeNull()
    await expect(server(() => [500, {}]).api.get('prj_1')).rejects.toThrow('500')
    await expect(server(() => [200, { success: false }]).api.list()).rejects.toThrow()
  })
})

describe('저장소의 지난 프로젝트와 합치기', () => {
  const { api } = server((url) => (url.includes('/projects?') ? ok({ content: [row(1), row(2)], totalPages: 1 }) : ok(detail)))
  const repos = createSnapshotRepositories({ server: api })

  it('목록은 등록한 것 다음에 지난 프로젝트. 기수 묶음에 4기가 생긴다', async () => {
    const list = await repos.projects.list()
    expect(list.map((p) => p.id)).toEqual(['prj_1', 'prj_2', ...PROJECTS.map((p) => p.id)])
    const tabs = generationTabs(list.filter((p) => p.status === 'done'))
    expect(tabs[0]).toMatchObject({ key: '4', label: '4기' })
    expect(tabs[0].projects.map((p) => p.id)).toEqual(['prj_1', 'prj_2'])
    // 하나만 등록해도 '기타'가 아니라 그 기수에
    expect(generationTabs([...PROJECTS.filter((p) => p.status === 'done'), list[0]])[0].projects.map((p) => p.id)).toEqual(['prj_1'])
  })

  it('지난 프로젝트는 서버에 묻지 않고, 검색에는 받은 것까지 나온다', async () => {
    expect((await repos.projects.get('agriguard'))?.name).toBe(PROJECTS.find((p) => p.id === 'agriguard')?.name)
    expect((await repos.projects.get('prj_1'))?.detail).toBe('예시 상세 설명')
    const hits = await repos.search.search('예시 프로젝트 2')
    expect(hits[0].doc).toMatchObject({ id: 'project-prj_2', meta: '4기' })
    expect(await createSnapshotRepositories({ server: api }).projects.get('agriguard')).not.toBeNull()
  })

  it('서버 없이 쓰면 저장소의 프로젝트만, 없는 id 는 null', async () => {
    const only = createSnapshotRepositories()
    expect(await only.projects.list()).toHaveLength(PROJECTS.length)
    expect(await only.projects.get('prj_1')).toBeNull()
  })
})
