import { beforeAll, describe, expect, it } from 'vitest'
import { voices } from '@/content/story'
import { createSessionStore } from '../auth/session'
import type { AdminRepoError } from '../common/errors'
import { setMockOptions } from '../common/mockContext'
import { createMockAdminRepositories } from '../repositories'
import { createAdminStore, memoryStorage } from '../store'
import { HOME_IMAGE_MAX, moveItem, validateReviewFields } from './mockRepository'
import { createContentsSeed } from './seed'
import type { ReviewCreate } from './types'

const NOW = Date.parse('2026-11-01T03:00:00Z')
beforeAll(() => setMockOptions({ latency: [0, 0], failureRate: 0 }))

async function signedIn() {
  const storage = memoryStorage()
  const store = createAdminStore({ storage, now: () => NOW })
  const repos = createMockAdminRepositories({ store, session: createSessionStore(storage), now: () => NOW })
  await repos.auth.enter('user-admin-b')
  return { store, repos }
}
const rejects = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('실패해야 합니다')
    },
    (e: AdminRepoError) => e,
  )
const file = (name = '예시.png', type = 'image/png', size = 3) => new File([new Uint8Array(size)], name, { type })
const review = (extra: Partial<ReviewCreate> = {}): ReviewCreate => ({ cohort: 4, name: '예시 멤버', part: 'Frontend', content: '예시 후기입니다.', ...extra })

describe('홈페이지 콘텐츠 seed', () => {
  const seed = createContentsSeed({ now: NOW })
  it('리뷰 = content/story.ts 회고 (공개 동의 · 기수가 기록된 voices, 이름 · 파트 · 문장 · 기수 · 순서)', () => {
    const shown = voices.filter((v) => v.quote.trim() && v.name.trim() && v.consent?.date && v.consent.by)
    expect(shown.every((v) => v.generation)).toBe(true)
    expect(seed.reviews.map((r) => [r.name, r.part, r.content, r.cohort])).toEqual(shown.map((v) => [v.name, v.part, v.quote, v.generation]))
    expect(seed.reviews.every((r) => r.isPublic && r.photoUrl === null)).toBe(true)
  })

  it('활동 사진(sortOrder 1부터) · 리뷰 · 지금 회차 포스터 · 영역별 마지막 변경', () => {
    expect(seed.images.map((i) => i.sortOrder)).toEqual(seed.images.map((_, n) => n + 1))
    expect(seed.images.length).toBeLessThanOrEqual(HOME_IMAGE_MAX)
    expect(seed.reviews.every((r) => r.content.length <= 200)).toBe(true)
    expect(seed.recruitmentPoster?.recruitmentId).toBe(seed.currentRecruitment?.rid)
    expect(seed.lastModified.images && seed.lastModified.reviews && seed.lastModified.recruitmentPoster).toBeTruthy()
  })
})

describe('활동 사진 (API-OPS-003~005)', () => {
  it('moveItem: 앞으로 · 뒤로, 범위 밖은 그대로', () => {
    expect(moveItem(['a', 'b', 'c'], 1, 0)).toEqual(['b', 'a', 'c'])
    expect(moveItem(['a', 'b', 'c'], 1, 2)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
  })

  it('순서: 전체 id 를 받아 sortOrder 를 1부터 다시 매기고 변경자를 남긴다. 목록이 다르면 409', async () => {
    const { repos } = await signedIn()
    const ids = (await repos.contents.get()).images.map((i) => i.imageId)
    const next = moveItem(ids, ids.length - 1, 0)
    await repos.contents.reorderImages(next)
    const after = await repos.contents.get()
    expect(after.images.map((i) => [i.imageId, i.sortOrder])).toEqual(next.map((id, n) => [id, n + 1]))
    expect(after.lastModified.images).toMatchObject({ by: { name: '운영진B' }, at: new Date(NOW).toISOString() })
    expect((await rejects(repos.contents.reorderImages(next.slice(1)))).code).toBe('CONFLICT')
    expect((await rejects(repos.contents.reorderImages([next[0], ...next.slice(0, -1)]))).code).toBe('CONFLICT')
  })

  it('파일을 바로 받아 맨 뒤에 추가, 최대 8장 (409)', async () => {
    const { repos, store } = await signedIn()
    const start = store.get('contents').images.length
    const added = await repos.contents.addImage(file('예시_추가.png'))
    expect(store.get('contents').images.at(-1)).toEqual(added)
    expect(added.sortOrder).toBe(start + 1)
    for (let i = start + 1; i < HOME_IMAGE_MAX; i++) await repos.contents.addImage(file())
    expect(store.get('contents').images).toHaveLength(HOME_IMAGE_MAX)
    expect(await rejects(repos.contents.addImage(file()))).toMatchObject({ code: 'CONFLICT', message: '사진은 최대 8장까지 올릴 수 있습니다.' })
  })

  it('JPG · PNG 5MB 이하만', async () => {
    const { repos } = await signedIn()
    expect((await rejects(repos.contents.addImage(file('big.png', 'image/png', 5 * 1024 * 1024 + 1)))).message).toBe('사진은 5MB 이하로 올려 주세요.')
    expect((await rejects(repos.contents.addImage(file('a.webp', 'image/webp')))).message).toBe('JPG · PNG 파일만 올릴 수 있어요.')
  })

  it('삭제하면 빠지고 순서를 다시 매긴다. 마지막 1장은 지울 수 없다 (409)', async () => {
    const { repos, store } = await signedIn()
    const ids = store.get('contents').images.map((i) => i.imageId)
    await repos.contents.deleteImage(ids[0])
    expect(store.get('contents').images[0]).toMatchObject({ imageId: ids[1], sortOrder: 1 })
    for (const id of ids.slice(1, -1)) await repos.contents.deleteImage(id)
    expect(await rejects(repos.contents.deleteImage(ids.at(-1)!))).toMatchObject({ code: 'CONFLICT', message: '사진은 최소 1장은 남겨야 합니다.' })
    expect((await rejects(repos.contents.deleteImage(ids[0]))).code).toBe('NOT_FOUND')
  })
})

describe('리뷰 (API-OPS-006 · 007)', () => {
  it('입력 확인: 기수 · 이름 · 파트 · 후기 필수, 후기 200자. 보낸 칸만 본다', () => {
    expect(validateReviewFields(review())).toEqual({})
    expect(validateReviewFields(review({ content: '가'.repeat(200) }))).toEqual({})
    expect(validateReviewFields(review({ content: '가'.repeat(201) }))).toEqual({ content: '후기는 200자 이하로 입력해 주세요.' })
    expect(Object.keys(validateReviewFields(review({ cohort: 0, name: ' ', part: '', content: '' }))).sort()).toEqual(['cohort', 'content', 'name', 'part'])
    expect(validateReviewFields({ name: '예시' })).toEqual({})
  })

  it('등록: 공개 기본값 · 사진 선택 (사진 없으면 photoUrl null), 변경자 기록', async () => {
    const { repos } = await signedIn()
    const plain = await repos.contents.addReview(review())
    expect(plain).toMatchObject({ cohort: 4, isPublic: true, photoUrl: null })
    const withPhoto = await repos.contents.addReview(review({ isPublic: false, photo: file('예시사진.jpg', 'image/jpeg') }))
    expect(withPhoto.isPublic).toBe(false)
    expect(withPhoto.photoUrl).toMatch(/^blob:/)
    expect((await repos.contents.get()).lastModified.reviews?.by).toMatchObject({ name: '운영진B' })
    expect((await rejects(repos.contents.addReview(review({ photo: file('big.jpg', 'image/jpeg', 2 * 1024 * 1024 + 1) })))).message).toBe('리뷰 사진은 2MB 이하로 올려 주세요.')
  })

  it('수정: 보낸 칸만 바뀌고, 사진은 교체 · 삭제 · 유지. 둘을 함께 보내거나 빈 요청이면 400, 없는 리뷰는 404', async () => {
    const { repos } = await signedIn()
    const added = await repos.contents.addReview(review({ photo: file('a.png') }))
    const hidden = await repos.contents.updateReview(added.reviewId, { isPublic: false })
    expect(hidden).toMatchObject({ ...added, isPublic: false })
    const edited = await repos.contents.updateReview(added.reviewId, { content: ' 예시 후기를 고쳤습니다. ', cohort: 3 })
    expect(edited).toMatchObject({ content: '예시 후기를 고쳤습니다.', cohort: 3, photoUrl: added.photoUrl, name: added.name })
    const swapped = await repos.contents.updateReview(added.reviewId, { photo: file('b.png') })
    expect(swapped.photoUrl).not.toBe(added.photoUrl)
    expect((await repos.contents.updateReview(added.reviewId, { removePhoto: true })).photoUrl).toBeNull()
    expect((await rejects(repos.contents.updateReview(added.reviewId, { photo: file(), removePhoto: true }))).code).toBe('VALIDATION')
    expect((await rejects(repos.contents.updateReview(added.reviewId, {}))).code).toBe('VALIDATION')
    expect((await rejects(repos.contents.updateReview(added.reviewId, { name: ' ' }))).fields).toHaveProperty('name')
    expect((await rejects(repos.contents.updateReview('없음', { isPublic: true }))).code).toBe('NOT_FOUND')
  })
})

describe('모집 포스터 (API-OPS-008)', () => {
  it('지금 회차의 포스터를 바꾸면 새 그림 + 변경자 · 시각, JPG · PNG 10MB 이하. 없는 회차는 404', async () => {
    const { repos } = await signedIn()
    const current = await repos.contents.currentRecruitment()
    expect(current).toMatchObject({ cohort: 5 })
    const poster = await repos.contents.setPoster(current!.rid, file('예시포스터.png'))
    const after = await repos.contents.get()
    expect(after.recruitmentPoster).toEqual(poster)
    expect(poster.recruitmentId).toBe(current!.rid)
    expect(after.lastModified.recruitmentPoster).toMatchObject({ by: { name: '운영진B' }, at: new Date(NOW).toISOString() })
    expect((await rejects(repos.contents.setPoster(current!.rid, file('big.png', 'image/png', 10 * 1024 * 1024 + 1)))).message).toBe('포스터는 10MB 이하로 올려 주세요.')
    expect((await rejects(repos.contents.setPoster('rct-none', file()))).code).toBe('NOT_FOUND')
  })
})
