import type { ActorRef, AuditStamp, IsoTime, Page, PageQuery } from '../common/types'

/**
 * 프로젝트 관리 (P-APJ-01 · 02, F-PRJ-003, API-PRJ-003~009).
 * 이름은 API 명세(docs/api/openapi.yaml)와 같게: cohort · thumbnail · images · members · links · isPublic.
 * 주인: 2단계 게시판 · 프로젝트 · 콘텐츠 담당.
 */

/** 올린 이미지 (API-PRJ-005 응답). 순서는 배열 순서 (= displayOrder) */
export interface ProjectImage {
  imageId: string
  imageUrl: string
}

/** 링크 한 줄 ('GitHub' · '서비스' · '데모 영상' …) */
export interface ProjectLink {
  label: string
  url: string
}

/** 언제 누가. 누구인지 모르면 by 는 null (서버가 이름을 주지 않는다) */
export interface ProjectStamp {
  by: ActorRef | null
  at: IsoTime
}

/** 목록 한 줄 (API-PRJ-003) */
export interface ProjectRow {
  id: string
  title: string
  /** 한 줄 설명. 서버의 목록 응답에는 아직 없어 빈 글자일 수 있다 */
  summary: string
  cohort: string | null
  thumbnailUrl: string | null
  isPublic: boolean
  /** 모르면 null ('-') */
  createdAt: IsoTime | null
  updatedAt: IsoTime | null
}

/** 프로젝트 하나 (API-PRJ-004, 수정 화면) */
export interface AdminProject {
  id: string
  /** 썸네일 (필수). 예전 기록을 옮겨 온 프로젝트는 없을 수 있다 → 화면이 글자 표지 */
  thumbnail: ProjectImage | null
  title: string
  /** 간단한 설명 (60자 이하, 저장소에서 옮겨 온 예전 설명은 더 길 수 있음) */
  summary: string
  /** 상세 설명 (선택, 글자 수 제한은 명세 '미정') */
  description: string
  /** 기수 ('4'). 화면은 정수 기수만 고른다 (2026-12-14 결정). 예전 기록에 없으면 null */
  cohort: string | null
  /** 추가 이미지 (최대 5장, 순서대로 보인다) */
  images: ProjectImage[]
  members: string[]
  links: ProjectLink[]
  isPublic: boolean
  /** 등록. 날짜를 모르면 null */
  created: ProjectStamp | null
  /** 마지막 수정 (내용 수정 · 공개 전환) */
  updated: ProjectStamp | null
}

/** 예시 저장소에 두는 모양 */
export interface StoredProject extends Omit<AdminProject, 'created'> {
  /** 등록 순서 */
  no: number
  createdAt: IsoTime
  /** 예전 기록을 옮겨 올 때 날짜가 없던 프로젝트 (createdAt 은 정렬용으로만 쓰고 화면에는 '-') */
  createdAtUnknown?: boolean
  created: AuditStamp
  deleted: AuditStamp | null
}

export interface ProjectsState {
  projects: StoredProject[]
}

export type ProjectVisibility = 'ALL' | 'PUBLIC' | 'PRIVATE'

/** API-PRJ-003 쿼리. 페이지당 기본 20 */
export interface ProjectListQuery extends PageQuery {
  /** 제목 · 간단한 설명 */
  keyword?: string
  /** 비우면 ALL */
  visibility?: ProjectVisibility
}

/** API-PRJ-006 · 007 요청 */
export interface ProjectInput {
  title: string
  summary: string
  cohort: string
  thumbnailImageId: string
  description: string
  /** 최대 5개, 배열 순서 = 표시 순서 */
  imageIds: string[]
  members: string[]
  links: ProjectLink[]
  isPublic: boolean
}

export type ProjectPage = Page<ProjectRow>
