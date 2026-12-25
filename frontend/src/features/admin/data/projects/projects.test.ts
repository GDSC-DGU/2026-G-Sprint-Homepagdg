import { beforeAll, describe, expect, it } from 'vitest'
import { PROJECTS, PUBLIC_PROJECTS } from '@/content'
import { createSessionStore } from '../auth/session'
import type { AdminRepoError } from '../common/errors'
import { setMockOptions } from '../common/mockContext'
import { createMockAdminRepositories } from '../repositories'
import { createAdminStore, memoryStorage } from '../store'
import { PROJECT_PAGE_SIZE, normalizeProjectInput, validateProjectInput } from './mockRepository'
import { createProjectsSeed } from './seed'
import type { AdminProject, ProjectInput } from './types'

const NOW = Date.parse('2026-11-01T03:00:00Z')
beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))

async function signedIn() {
  const storage = memoryStorage()
  const store = createAdminStore({ storage, now: () => NOW })
  const repos = createMockAdminRepositories({ store, session: createSessionStore(storage), now: () => NOW })
  await repos.auth.enter('user-admin-a')
  return { store, repos }
}
const rejects = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('실패해야 합니다')
    },
    (e: AdminRepoError) => e,
  )
const valid = (extra: Partial<ProjectInput> = {}): ProjectInput => ({
  title: '예시 프로젝트',
  summary: '예시 설명입니다.',
  cohort: '4',
  thumbnailImageId: 'img-example',
  description: '',
  imageIds: [],
  members: [],
  links: [],
  isPublic: false,
  ...extra,
})
const image = (name = 'example.png', type = 'image/png', size = 16) => new File([new Uint8Array(size)], name, { type })
/** 저장된 프로젝트를 그대로 다시 보내는 요청 (수정 화면에서 아무것도 안 바꾸고 저장) */
const inputOf = (p: AdminProject): ProjectInput => ({
  title: p.title,
  summary: p.summary,
  cohort: p.cohort ?? '',
  thumbnailImageId: p.thumbnail?.imageId ?? '',
  description: p.description,
  imageIds: p.images.map((i) => i.imageId),
  members: p.members,
  links: p.links,
  isPublic: p.isPublic,
})

describe('프로젝트 seed = 저장소의 실제 프로젝트', () => {
  const seed = createProjectsSeed({ now: NOW })
  const byId = (id: string) => seed.projects.find((p) => p.id === id)!
  it('모두 옮기고, 공개 여부는 공개 Projects 페이지와 같다 (비공개도 있음)', () => {
    expect(seed.projects).toHaveLength(PROJECTS.length)
    expect(seed.projects.filter((p) => p.isPublic).map((p) => p.id).sort()).toEqual(PUBLIC_PROJECTS.map((p) => p.id).sort())
    expect(seed.projects.some((p) => !p.isPublic)).toBe(true)
  })
  it('그림 경로는 저장소 그림 그대로, 추가 이미지는 5장까지', () => {
    for (const p of PROJECTS.filter((x) => x.cover)) expect(byId(p.id).thumbnail?.imageUrl).toBe(`/${p.cover!.src}`)
    for (const p of PROJECTS.filter((x) => !x.cover)) expect(byId(p.id).thumbnail).toBeNull()
    for (const p of seed.projects) expect(p.images.length).toBeLessThanOrEqual(5)
  })
  it('기수는 글자, 링크는 GitHub · 서비스 · 데모 영상 순서', () => {
    const yak = byId('yakjosim')
    expect(yak.cohort).toBe('3')
    expect(yak.links.map((l) => l.label)).toEqual(['GitHub', '서비스'])
    expect(byId('peekaboo').links.map((l) => l.label)).toEqual(['GitHub', '데모 영상 1', '데모 영상 2'])
    expect(byId('gdgoc-dgu-website').cohort).toBeNull()
  })
})

describe('프로젝트 목록 (API-PRJ-003)', () => {
  it('비공개 포함 최신 등록순 20개씩, 전체 개수', async () => {
    const { repos } = await signedIn()
    const page = await repos.projects.list({})
    expect(page).toMatchObject({ page: 1, pageSize: PROJECT_PAGE_SIZE, total: PROJECTS.length })
    expect(PROJECT_PAGE_SIZE).toBe(20)
    const times = page.items.flatMap((p) => p.createdAt ?? [])
    expect([...times].sort().reverse()).toEqual(times)
    expect(page.items.some((p) => p.createdAt === null)).toBe(true) // 날짜가 없는 예전 기록
  })

  it('공개 여부로 거르기: 공개 + 비공개 = 전체', async () => {
    const { repos } = await signedIn()
    const pub = await repos.projects.list({ visibility: 'PUBLIC', pageSize: 100 })
    const priv = await repos.projects.list({ visibility: 'PRIVATE', pageSize: 100 })
    expect(pub.items.every((p) => p.isPublic)).toBe(true)
    expect(priv.items.every((p) => !p.isPublic)).toBe(true)
    expect(pub.total + priv.total).toBe(PROJECTS.length)
    expect(pub.total).toBe(PUBLIC_PROJECTS.length)
  })

  it('검색은 제목 + 간단한 설명, 없으면 0개', async () => {
    const { repos } = await signedIn()
    expect((await repos.projects.list({ keyword: 'AgriGuard' })).items.map((p) => p.id)).toContain('agriguard')
    expect((await repos.projects.list({ keyword: '작물 질병' })).items.map((p) => p.id)).toContain('agriguard')
    expect((await repos.projects.list({ keyword: '없는 프로젝트 이름' })).total).toBe(0)
  })
})

describe('입력 확인 (F-PRJ-003, API-PRJ-006)', () => {
  it('필수: 썸네일 · 제목 · 간단한 설명(60자) · 기수', () => {
    expect(validateProjectInput(valid())).toEqual({})
    expect(validateProjectInput(valid({ summary: '가'.repeat(60) }))).toEqual({})
    expect(validateProjectInput(valid({ summary: '가'.repeat(61) })).summary).toBe('한 줄 설명을 60자 이내로 입력해 주세요.')
    expect(Object.keys(validateProjectInput(valid({ thumbnailImageId: '', title: ' ', summary: '', cohort: '' }))).sort()).toEqual(['cohort', 'summary', 'thumbnail', 'title'])
  })

  it('추가 이미지 5장까지, 링크는 이름 + http(s) 주소', () => {
    expect(validateProjectInput(valid({ imageIds: ['1', '2', '3', '4', '5'] }))).toEqual({})
    expect(validateProjectInput(valid({ imageIds: ['1', '2', '3', '4', '5', '6'] }))).toHaveProperty('images')
    expect(validateProjectInput(valid({ links: [{ label: 'GitHub', url: 'https://github.com/example/repo' }] }))).toEqual({})
    expect(Object.keys(validateProjectInput(valid({ links: [{ label: 'GitHub', url: 'https://github.com/x' }, { label: ' ', url: 'github.com/x' }] }))).sort()).toEqual(['links.1.label', 'links.1.url'])
  })

  it('다듬기: 앞뒤 공백, 빈 팀원 이름 빼기', () => {
    expect(normalizeProjectInput(valid({ title: ' 예시 ', members: [' 예시 멤버 01 ', '', ' '], links: [{ label: ' GitHub ', url: ' https://github.com/x ' }] }))).toMatchObject({
      title: '예시',
      members: ['예시 멤버 01'],
      links: [{ label: 'GitHub', url: 'https://github.com/x' }],
    })
  })
})

describe('이미지 올리기 (API-PRJ-005)', () => {
  it('JPG · PNG 5MB 이하만, 올리면 imageId · imageUrl', async () => {
    const { repos } = await signedIn()
    const ok = await repos.projects.uploadImage(image())
    expect(ok.imageId).toMatch(/^img/)
    expect((await rejects(repos.projects.uploadImage(image('a.gif', 'image/gif')))).message).toBe('JPG나 PNG 파일을 선택해 주세요.')
    expect((await rejects(repos.projects.uploadImage(image('big.png', 'image/png', 5 * 1024 * 1024 + 1)))).message).toBe('5MB가 넘지 않는 파일을 선택해 주세요.')
  })
})

describe('프로젝트 등록 · 수정 · 공개 · 삭제 (API-PRJ-004 · 006~009)', () => {
  it('등록: 올린 이미지로만, 등록한 계정 · 시각, 목록 맨 위', async () => {
    const { repos } = await signedIn()
    const thumb = await repos.projects.uploadImage(image('cover.png'))
    const extra = await repos.projects.uploadImage(image('screen.png'))
    const { projectId } = await repos.projects.create(valid({ thumbnailImageId: thumb.imageId, imageIds: [extra.imageId], members: ['예시 멤버 01', '예시 멤버 02'], links: [{ label: 'GitHub', url: 'https://github.com/example/repo' }] }))
    const created = await repos.projects.get(projectId)
    expect(created).toMatchObject({ title: '예시 프로젝트', cohort: '4', isPublic: false, thumbnail: thumb, images: [extra], members: ['예시 멤버 01', '예시 멤버 02'], created: { by: { name: '운영진A' }, at: new Date(NOW).toISOString() }, updated: null })
    expect((await repos.projects.list({})).items[0]).toMatchObject({ id: projectId, thumbnailUrl: thumb.imageUrl, updatedAt: null })
  })

  it('올린 적 없는 이미지 id 는 거절 (INVALID_IMAGE_ID)', async () => {
    const { repos } = await signedIn()
    expect((await rejects(repos.projects.create(valid({ thumbnailImageId: 'img-none' })))).fields).toEqual({ thumbnail: '사용할 수 없는 이미지입니다. 다시 올려 주세요.' })
    const thumb = await repos.projects.uploadImage(image())
    expect((await rejects(repos.projects.create(valid({ thumbnailImageId: thumb.imageId, imageIds: ['img-none'] })))).fields).toHaveProperty('images')
  })

  it('수정: 붙어 있던 이미지는 그대로 쓰고, 순서를 바꾸면 그 순서. 수정 기록이 남는다', async () => {
    const { repos } = await signedIn()
    const before = await repos.projects.get('yakjosim')
    const reversed = [...before.images].reverse()
    expect(await repos.projects.update('yakjosim', { ...inputOf(before), summary: '예시로 바꾼 설명', imageIds: reversed.map((i) => i.imageId) })).toEqual({ projectId: 'yakjosim' })
    const after = await repos.projects.get('yakjosim')
    expect(after).toMatchObject({ summary: '예시로 바꾼 설명', thumbnail: before.thumbnail, images: reversed, created: before.created, updated: { by: { name: '운영진A' } } })
    expect((await rejects(repos.projects.get('없음'))).code).toBe('NOT_FOUND')
    expect((await rejects(repos.projects.update('yakjosim', { ...inputOf(before), summary: '' }))).fields).toHaveProperty('summary')
  })

  it('공개 · 비공개 바로 바꾸기 (수정 기록 남음)', async () => {
    const { repos } = await signedIn()
    const before = await repos.projects.get('agriguard')
    expect(await repos.projects.setVisibility('agriguard', !before.isPublic)).toEqual({ projectId: 'agriguard', isPublic: !before.isPublic })
    expect(await repos.projects.get('agriguard')).toMatchObject({ isPublic: !before.isPublic, updated: { by: { name: '운영진A' } } })
    expect((await rejects(repos.projects.setVisibility('없음', true))).code).toBe('NOT_FOUND')
  })

  it('삭제: 한 개씩, 삭제 상태로만 (누가 · 언제), 목록 · 수정 화면에서 빠진다', async () => {
    const { repos, store } = await signedIn()
    await repos.projects.remove('agriguard')
    expect(store.get('projects').projects.find((p) => p.id === 'agriguard')?.deleted?.by).toMatchObject({ name: '운영진A' })
    expect((await repos.projects.list({})).total).toBe(PROJECTS.length - 1)
    expect((await rejects(repos.projects.get('agriguard'))).code).toBe('NOT_FOUND')
    expect((await rejects(repos.projects.remove('agriguard'))).code).toBe('NOT_FOUND')
  })
})
