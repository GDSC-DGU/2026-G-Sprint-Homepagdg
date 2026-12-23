import { AdminRepoError } from '../common/errors'
import { checkFile, FILE_RULES, type FileRule } from '../common/fileRules'
import { newId } from '../common/list'
import { isoNow, requireActor, respond, type MockContext } from '../common/mockContext'
import type { AuditStamp } from '../common/types'
import type { ContentsRepository } from './repository'
import type { HomeImage, Review, ReviewCreate } from './types'

/** 홈 사진 최대 장 수 (API-OPS-003 409 IMAGE_LIMIT_EXCEEDED) */
export const HOME_IMAGE_MAX = 8
/** 홈 사진 최소 장 수 (API-OPS-004 409 LAST_IMAGE_REQUIRED) */
export const HOME_IMAGE_MIN = 1
/** 후기 최대 글자 수 (API-OPS-006 · 007) */
export const REVIEW_CONTENT_MAX = 200

/** 후기 칸 확인 (API-OPS-006 · 007): 기수 · 이름 · 파트 · 후기 필수, 후기 200자 이하. 보낸 칸만 본다 (PATCH) */
export function validateReviewFields(input: Partial<Pick<ReviewCreate, 'cohort' | 'name' | 'part' | 'content'>>): Record<string, string> {
  const e: Record<string, string> = {}
  if ('cohort' in input && !(Number.isInteger(input.cohort) && input.cohort! >= 1)) e.cohort = '기수를 선택해 주세요.'
  if ('name' in input && !input.name?.trim()) e.name = '이름을 입력해 주세요.'
  if ('part' in input && !input.part?.trim()) e.part = '파트를 입력해 주세요.'
  if ('content' in input) {
    if (!input.content?.trim()) e.content = '후기를 입력해 주세요.'
    else if (input.content.trim().length > REVIEW_CONTENT_MAX) e.content = `후기를 ${REVIEW_CONTENT_MAX}자 이내로 입력해 주세요.`
  }
  return e
}

/**
 * 순서 바꾸기: from 자리의 것을 to 자리로 옮긴 새 배열. 범위 밖이면 그대로.
 * 화면의 [앞으로] · [뒤로] 버튼이 쓴다.
 */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

const ordered = (images: readonly Omit<HomeImage, 'sortOrder'>[]): HomeImage[] => images.map((i, n) => ({ imageId: i.imageId, imageUrl: i.imageUrl, sortOrder: n + 1 }))

/** 홈페이지 콘텐츠 예시 저장소 (store 의 contents 칸). 주인: 2단계 콘텐츠 담당 */
export function createMockContentsRepository(ctx: MockContext): ContentsRepository {
  const state = () => ctx.store.get('contents')
  const stamp = (): AuditStamp => ({ by: requireActor(ctx), at: isoNow(ctx) })
  /** 파일을 받아 이 브라우저 안 주소로 (서버 저장 흉내). 형식 · 용량이 틀리면 415 · 413 과 같은 문구 */
  const keep = (file: File, rule: FileRule): string => {
    const problem = checkFile(file, rule)
    if (problem) throw new AdminRepoError('VALIDATION', problem)
    const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : `blob:example/${newId('file')}`
    const fileId = newId('file')
    ctx.files.set(fileId, { fileId, url, name: file.name, type: file.type, size: file.size })
    return url
  }
  /**
   * 저장소의 파일도 지우기 (사진 삭제 · 교체). 예시 화면에서는 이 브라우저 안 object URL 을 놓아준다.
   * seed 의 예시 그림(data URL)은 놓아줄 것이 없다.
   */
  const discard = (url: string | null | undefined) => {
    if (!url?.startsWith('blob:')) return
    for (const [id, f] of ctx.files) if (f.url === url) ctx.files.delete(id)
    // 화면이 새 목록을 받기 전까지 옛 그림이 잠깐 남아 있으므로 조금 뒤에 놓아준다 (빈 그림이 번쩍이지 않게)
    if (typeof URL.revokeObjectURL === 'function') setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  const invalid = (fields: Record<string, string>) => {
    if (Object.keys(fields).length) throw new AdminRepoError('VALIDATION', '입력한 내용을 확인해 주세요.', { fields })
  }

  return {
    get: () => respond(() => state()),

    // 모집 관리의 회차 목록(API-RCT-006, 최신 기수 순) 맨 앞
    currentRecruitment: () =>
      respond(() => {
        const newest = [...ctx.store.get('recruit').rounds].sort((a, b) => b.recruitment.cohort - a.recruitment.cohort)[0]?.recruitment
        return newest ? { rid: newest.rid, cohort: newest.cohort, title: newest.title, applyStartAt: newest.applyStartAt, applyEndAt: newest.applyEndAt } : null
      }),

    addImage: (file) =>
      respond(() => {
        const s = stamp()
        if (state().images.length >= HOME_IMAGE_MAX) throw new AdminRepoError('CONFLICT', `사진은 ${HOME_IMAGE_MAX}장까지 추가할 수 있습니다.`)
        const imageUrl = keep(file, FILE_RULES.homeImage)
        const images = ordered([...state().images, { imageId: newId('img'), imageUrl }])
        ctx.store.set('contents', (c) => ({ ...c, images, lastModified: { ...c.lastModified, images: s } }))
        return images[images.length - 1]
      }),

    reorderImages: (imageIds) =>
      respond(() => {
        const s = stamp()
        const current = state().images
        // 지금 있는 사진을 빠짐없이 한 번씩 (다른 사람이 그사이 바꿨으면 다시 불러오게)
        const same = imageIds.length === current.length && new Set(imageIds).size === imageIds.length && current.every((i) => imageIds.includes(i.imageId))
        if (!same) throw new AdminRepoError('CONFLICT', '그사이 사진 목록이 바뀌었습니다. 새로 고침한 뒤 다시 바꿔 주세요.')
        ctx.store.set('contents', (c) => {
          const byId = new Map(c.images.map((i) => [i.imageId, i]))
          return { ...c, images: ordered(imageIds.map((id) => byId.get(id)!)), lastModified: { ...c.lastModified, images: s } }
        })
      }),

    deleteImage: (imageId) =>
      respond(() => {
        const s = stamp()
        const target = state().images.find((i) => i.imageId === imageId)
        if (!target) throw new AdminRepoError('NOT_FOUND', '사진을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.')
        if (state().images.length <= HOME_IMAGE_MIN) throw new AdminRepoError('CONFLICT', '사진은 한 장 이상 있어야 합니다. 다른 사진을 추가한 뒤 삭제해 주세요.')
        ctx.store.set('contents', (c) => ({ ...c, images: ordered(c.images.filter((i) => i.imageId !== imageId)), lastModified: { ...c.lastModified, images: s } }))
        discard(target.imageUrl)
      }),

    addReview: (input) =>
      respond(() => {
        const s = stamp()
        invalid(validateReviewFields(input))
        const photoUrl = input.photo ? keep(input.photo, FILE_RULES.reviewPhoto) : null
        const review: Review = { reviewId: newId('review'), cohort: input.cohort, name: input.name.trim(), part: input.part.trim(), content: input.content.trim(), photoUrl, isPublic: input.isPublic ?? true }
        ctx.store.set('contents', (c) => ({ ...c, reviews: [...c.reviews, review], lastModified: { ...c.lastModified, reviews: s } }))
        return review
      }),

    updateReview: (reviewId, patch) =>
      respond(() => {
        const s = stamp()
        const { photo, removePhoto, ...fields } = patch
        if (photo && removePhoto) throw new AdminRepoError('VALIDATION', '사진 교체와 삭제는 함께 할 수 없습니다.')
        if (!Object.keys(fields).length && !photo && !removePhoto) throw new AdminRepoError('VALIDATION', '바꾼 내용이 없습니다.')
        invalid(validateReviewFields(fields))
        const prev = state().reviews.find((r) => r.reviewId === reviewId)
        if (!prev) throw new AdminRepoError('NOT_FOUND', '후기를 찾을 수 없습니다.')
        const photoUrl = photo ? keep(photo, FILE_RULES.reviewPhoto) : removePhoto ? null : prev.photoUrl
        const next: Review = {
          ...prev,
          ...(fields.cohort !== undefined && { cohort: fields.cohort }),
          ...(fields.name !== undefined && { name: fields.name.trim() }),
          ...(fields.part !== undefined && { part: fields.part.trim() }),
          ...(fields.content !== undefined && { content: fields.content.trim() }),
          ...(fields.isPublic !== undefined && { isPublic: fields.isPublic }),
          photoUrl,
        }
        ctx.store.set('contents', (c) => ({ ...c, reviews: c.reviews.map((r) => (r.reviewId === reviewId ? next : r)), lastModified: { ...c.lastModified, reviews: s } }))
        // 사진 교체 · 삭제 때 저장소의 기존 파일도 삭제
        if (prev.photoUrl !== photoUrl) discard(prev.photoUrl)
        return next
      }),

    setPoster: (rid, file) =>
      respond(() => {
        const s = stamp()
        if (!ctx.store.get('recruit').rounds.some((r) => r.recruitment.rid === rid)) throw new AdminRepoError('NOT_FOUND', '모집 회차를 찾을 수 없습니다.')
        const imageUrl = keep(file, FILE_RULES.recruitPoster)
        const prev = state().recruitmentPoster
        const poster = { recruitmentId: rid, imageUrl }
        ctx.store.set('contents', (c) => ({ ...c, recruitmentPoster: poster, lastModified: { ...c.lastModified, recruitmentPoster: s } }))
        if (prev && prev.imageUrl !== imageUrl) discard(prev.imageUrl)
        return poster
      }),
  }
}
