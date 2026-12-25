import type { PlaceId } from '@/domain/types'
import { TEAMS_OPEN } from './openParts'
import { PLACE_BY_ID } from './places'

/** 머리말 메뉴 · 폰 전체 메뉴 (2026-12-23 새 디자인: 아래 칸 없이 네 개만). 가장 중요한 지원하기를 맨 오른쪽에 둔다. 이름과 주소는 config/places.ts 에서 온다. 커뮤니티(/teams)는 운영에서 실제 게시판을 켠 뒤에 */
export interface MenuEntry {
  id: PlaceId
  label: string
  to: string
}

const entry = (id: PlaceId): MenuEntry => ({ id, label: PLACE_BY_ID[id].label, to: PLACE_BY_ID[id].path })

export const SITE_MENU: readonly MenuEntry[] = [entry('community'), entry('projects'), ...(TEAMS_OPEN ? [entry('teams')] : []), entry('recruits')]
