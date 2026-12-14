import type { CurrentRecruitment, HomeImage, RecruitmentPoster, Review, ReviewCreate, ReviewPatch, SiteContent } from './types'

/** 홈페이지 콘텐츠 저장소 (메서드 하나 = 명세서 API 하나). 주인: 2단계 콘텐츠 담당 */
export interface ContentsRepository {
  /** API-OPS-002 GET /api/v1/admin/site-content — 비공개 리뷰 포함, 사진은 sortOrder 순 */
  get(): Promise<SiteContent>
  /** API-OPS-003 POST /api/v1/admin/home/images (file) — 맨 뒤에 추가, 최대 8장 (409) */
  addImage(file: File): Promise<HomeImage>
  /** API-OPS-004 DELETE /api/v1/admin/home/images/{imageId} — 마지막 1장은 삭제 불가 (409) */
  deleteImage(imageId: string): Promise<void>
  /** API-OPS-005 PUT /api/v1/admin/home/images/order { imageIds } — 지금 있는 사진 전부를 표시 순서대로 (다르면 409) */
  reorderImages(imageIds: string[]): Promise<void>
  /** API-OPS-006 POST /api/v1/admin/home/reviews (multipart) */
  addReview(input: ReviewCreate): Promise<Review>
  /** API-OPS-007 PATCH /api/v1/admin/home/reviews/{reviewId} (multipart, 바꿀 항목만). 리뷰 삭제 API 는 없다: 숨길 때는 비공개 */
  updateReview(reviewId: string, patch: ReviewPatch): Promise<Review>
  /** API-OPS-008 PUT /api/v1/admin/recruitments/{rid}/poster (file) — 기존 포스터는 저장소에서도 삭제 */
  setPoster(rid: string, file: File): Promise<RecruitmentPoster>
  /** API-RCT-006 GET /api/v1/admin/recruitments 의 맨 앞(최신 기수) 회차. 포스터를 바꿀 회차 */
  currentRecruitment(): Promise<CurrentRecruitment | null>
}
