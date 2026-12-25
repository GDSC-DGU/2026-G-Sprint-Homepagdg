import type { Project, ProjectImage } from '@/domain/types'

/** 프로젝트 그림 고르기와 볼거리 순서 (화면과 상관없는 계산만). exhibit.test.ts 에 테스트 */

/**
 * 팀 확인(teamCleared) 전 그림도 보여 줄지.
 * 시안 단계라 true. 공개 전에 false 로 바꾸면 teamCleared: true 인 그림만 나오고, 나머지 프로젝트는 글자 표지로 바뀐다.
 */
export const SHOW_UNCLEARED_IMAGES = true

export const isShownImage = (img: ProjectImage | undefined, showUncleared = SHOW_UNCLEARED_IMAGES): img is ProjectImage =>
  Boolean(img && (img.teamCleared || showUncleared))

/** 표지: 보여 줄 수 있는 cover. 없으면 화면이 글자 표지를 그린다 */
export const projectCover = (p: Pick<Project, 'cover'>, showUncleared = SHOW_UNCLEARED_IMAGES): ProjectImage | undefined =>
  isShownImage(p.cover, showUncleared) ? p.cover : undefined

/**
 * 로고: 표지가 로고면 그것, 아니면 images 의 첫 로고. 모집 파트 아이콘 줄이 쓴다.
 * 표지를 팀 소개 이미지로 바꾼 작품도 원래 로고는 images 에 남겨 두므로 그 줄에서 빠지지 않는다.
 */
export const projectLogo = (p: Pick<Project, 'cover' | 'images'>, showUncleared = SHOW_UNCLEARED_IMAGES): ProjectImage | undefined =>
  [p.cover, ...(p.images ?? [])].find((img): img is ProjectImage => img?.kind === 'logo' && isShownImage(img, showUncleared))

/** 화면 캡처 · 소개 이미지처럼 그 자체로 작업을 보여 주는 그림인지 (로고 · 구조도가 아닌 것) */
export const isWorkImage = (img: ProjectImage | undefined) => img?.kind === 'screen' || img?.kind === 'promo' || img?.kind === 'mobile'

/** 지금 열리는 서비스가 있는지 (projects.json 의 url 은 실제로 열리는 웹 · 스토어 주소만 적는다: docs/CONTENT.md) */
export const isLive = (p: Pick<Project, 'url'>): boolean => Boolean(p.url)

/**
 * 목록 안 순서: 실제 화면 그림 + 지금 열리는 서비스(0) → 둘 중 하나(1) → 로고 · 구조도 표지(2) → 글자 표지(3).
 * 처음 보는 사람이 '정말 만들었나'를 먼저 확인할 수 있는 작품부터 건다. 같은 순위 안은 받은 순서(이름순)를 지킨다.
 */
export function exhibitRank(p: Pick<Project, 'cover' | 'url'>, showUncleared = SHOW_UNCLEARED_IMAGES): number {
  const cover = projectCover(p, showUncleared)
  const work = isWorkImage(cover)
  const live = isLive(p)
  if (work && live) return 0
  if (work || live) return 1
  return cover ? 2 : 3
}

/** 16:9 보다 옆으로 긴 표지(InGlo)는 왼쪽의 이름이 잘리지 않게 왼쪽에 맞춘다 */
export const coverPosition = (img: Pick<ProjectImage, 'width' | 'height'>): { objectPosition: string } | undefined =>
  img.width / img.height > 1.8 ? { objectPosition: '0% 50%' } : undefined

/** public/ 기준 경로 → 실제 주소 (VITE_BASE=./ 로 하위 경로에 올린 미리보기에서도 맞게). 관리자에서 올린 그림(https 주소)은 그대로 */
export const assetUrl = (src: string) => (/^https?:\/\//i.test(src) ? src : `${import.meta.env.BASE_URL}${src}`)
