import type { Attachment, Ymd } from '@/features/teams/data/types'

/** 소식 분류 (관리자 '소식 쓰기'와 같은 이름과 순서) */
export const NEWS_CATEGORIES = ['공지', '세션', '행사', '정보 공유', '기타'] as const
export type NewsCategory = (typeof NEWS_CATEGORIES)[number]

export interface NewsPost {
  id: string
  category: NewsCategory
  title: string
  /** 일반 텍스트 */
  content: string
  /** 운영진이 쓴 글은 '운영진' */
  author: string
  createdAt: string
  /** 고친 적이 있으면 '수정됨' */
  edited: boolean
  /** 세션과 행사의 기간. 그 밖에는 null */
  startDate: Ymd | null
  endDate: Ymd | null
}

export interface NewsDetail extends NewsPost {
  attachments: Attachment[]
}
