import { describe, expect, it } from 'vitest'
import { ADMIN_SAMPLE } from '../sample'
import { GENERATIONS } from '@/content'
import type { AdminProject } from '../data/projects/types'
import { GENERATION_OPTIONS, draftChanged, draftFromProject, emptyProjectDraft, fileNameOf, linkErrorsOnScreen, moveItem, toProjectInput, validateProjectDraft } from './projectForm'

const project: AdminProject = {
  id: 'p1',
  no: 1,
  thumbnail: { imageId: 'img-cover', imageUrl: '/project-images/agriguard.webp' },
  title: '예시 프로젝트',
  summary: '예시 설명',
  description: '예시 상세 설명',
  cohort: '3',
  images: [
    { imageId: 'img-1', imageUrl: '/project-images/a.webp' },
    { imageId: 'img-2', imageUrl: '/project-images/b.webp' },
  ],
  members: ['예시 멤버 01', '예시 멤버 02'],
  links: [{ label: 'GitHub', url: 'https://github.com/example/repo' }],
  isPublic: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  created: { by: { kind: 'system', name: '시스템' }, at: '2026-01-01T00:00:00.000Z' },
  updated: null,
  deleted: null,
}

describe('프로젝트 등록 · 수정 폼 (P-APJ-02, F-PRJ-003)', () => {
  it('새 프로젝트는 비공개가 기본값 (API-PRJ-006), 링크는 빈 줄 하나(보내지 않음), 빈 칸은 필수 오류 4개', () => {
    const d = emptyProjectDraft()
    expect(d.isPublic).toBe(false)
    expect(d.links).toEqual([{ label: '', url: '' }])
    expect(toProjectInput(d).links).toEqual([])
    expect(Object.keys(validateProjectDraft(d)).sort()).toEqual(['cohort', 'summary', 'thumbnail', 'title'])
  })

  it('수정 모드: 저장된 값으로 채우고, 그대로 보내면 같은 값', () => {
    const d = draftFromProject(project)
    expect(d).toMatchObject({ cohort: '3', members: '예시 멤버 01, 예시 멤버 02', isPublic: false })
    expect(toProjectInput(d)).toEqual({
      title: project.title,
      summary: project.summary,
      cohort: '3',
      thumbnailImageId: 'img-cover',
      description: project.description,
      imageIds: ['img-1', 'img-2'],
      members: project.members,
      links: project.links,
      isPublic: false,
    })
    expect(draftChanged(d, draftFromProject(project))).toBe(false)
    expect(draftChanged({ ...d, isPublic: true }, d)).toBe(true)
  })

  it('팀원은 쉼표 · 줄바꿈으로 나누고, 빈 링크 줄은 보내지 않는다', () => {
    const d = { ...draftFromProject(project), members: '예시 멤버 01,, 예시 멤버 02\n', links: [{ label: '', url: ' ' }, { label: '서비스', url: 'https://example.com' }] }
    expect(toProjectInput(d)).toMatchObject({ members: ['예시 멤버 01', '예시 멤버 02'], links: [{ label: '서비스', url: 'https://example.com' }] })
  })

  it('링크 오류는 화면의 줄 번호로 (앞의 빈 줄을 건너뛴 만큼)', () => {
    const d = { ...draftFromProject(project), links: [{ label: '', url: '' }, { label: '', url: 'github.com/x' }] }
    expect(validateProjectDraft(d)).toEqual({ 'links.1.label': '링크 이름을 입력해 주세요.', 'links.1.url': expect.stringContaining('https://') })
    expect(linkErrorsOnScreen(d, { 'links.0.url': '오류', title: '제목 오류' })).toEqual({ 'links.1.url': '오류', title: '제목 오류' })
  })

  it('추가 이미지 순서 바꾸기', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b'])
  })

  it('파일 이름 · 기수 고르기 (정수 기수만, 최신부터)', () => {
    expect(fileNameOf('/gdg/project-images/a%20b.webp?v=1')).toBe('a b.webp')
    expect(fileNameOf('data:image/svg+xml,...')).toBe(ADMIN_SAMPLE ? '예시 이미지' : '이미지')
    expect(fileNameOf('blob:http://x/1')).toBe('올린 이미지')
    expect(GENERATION_OPTIONS.map((o) => o.value)).toEqual(GENERATIONS.map((g) => String(g.n)).reverse())
  })
})
