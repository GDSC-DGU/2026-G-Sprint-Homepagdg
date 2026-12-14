import type { AuditStamp } from '../common/types'

/**
 * 홈페이지 콘텐츠 관리 (P-ACT-01 · 02, F-OPS-001, API-OPS-002~008).
 * 모양은 API 응답과 같게 (imageId · reviewId · cohort · part …). 영역별 마지막 변경만 관리자 화면 공용 AuditStamp 로 든다.
 * 주인: 2단계 게시판 · 프로젝트 · 콘텐츠 담당.
 */

/** 홈 활동 사진 (API-OPS-002 images[]) */
export interface HomeImage {
  imageId: string
  imageUrl: string
  /** 1부터, 홈 슬라이드 순서 */
  sortOrder: number
}

/** 지난 기수 리뷰 (API-OPS-002 reviews[]) */
export interface Review {
  reviewId: string
  /** 활동한 기수 (필수) */
  cohort: number
  /** 본인이 고른 표기 (실명 · 성만 · 이니셜) */
  name: string
  /** 트랙 / 파트 */
  part: string
  /** 후기 (200자 이하) */
  content: string
  /** 없으면 기본 이미지 */
  photoUrl: string | null
  isPublic: boolean
}

/** 모집 포스터 (API-OPS-002 recruitmentPoster) */
export interface RecruitmentPoster {
  recruitmentId: string
  imageUrl: string
}

/** 포스터를 바꿀 모집 회차 = 모집 회차 목록(API-RCT-006, 최신 기수 순)의 맨 앞 */
export interface CurrentRecruitment {
  rid: string
  cohort: number
  title: string
}

/** 영역별 마지막 변경 (API-OPS-002 lastModified, 기록이 없으면 null) */
export interface LastModified {
  images: AuditStamp | null
  reviews: AuditStamp | null
  recruitmentPoster: AuditStamp | null
}

/** store 의 contents 칸 = API-OPS-002 응답 + 지금 모집 회차 (예시) */
export interface SiteContent {
  /** sortOrder 오름차순 (최소 1장 · 최대 8장) */
  images: HomeImage[]
  /** 공개 · 비공개 모두 */
  reviews: Review[]
  /** 지금 모집 회차의 포스터. 없으면 Recruits 에는 지원 기간 안내만 */
  recruitmentPoster: RecruitmentPoster | null
  lastModified: LastModified
  /** 예시 저장소만: 지금 모집 회차 (실제는 API-RCT-006 에서) */
  currentRecruitment: CurrentRecruitment | null
}

/** API-OPS-006 요청 (multipart). photo 는 선택 */
export interface ReviewCreate {
  cohort: number
  name: string
  part: string
  content: string
  /** 생략하면 true */
  isPublic?: boolean
  photo?: File
}

/** API-OPS-007 요청: 바꿀 항목만. photo 와 removePhoto 는 함께 보낼 수 없다 */
export interface ReviewPatch {
  cohort?: number
  name?: string
  part?: string
  content?: string
  isPublic?: boolean
  photo?: File
  removePhoto?: true
}
