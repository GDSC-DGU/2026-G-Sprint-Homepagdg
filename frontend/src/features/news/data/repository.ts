import type { Attachment } from '@/features/teams/data/types'
import type { NewsDetail, NewsPost } from './types'

/** 소식의 '창구'. 화면은 이 인터페이스만 쓴다. 실제 구현은 httpRepository.ts, 테스트는 Provider 로 가짜를 넣는다 */
export interface NewsRepository {
  /** 모든 소식, 최신순. 날짜와 분류로 묶어 보여 주려고 한꺼번에 받는다 */
  all(): Promise<NewsPost[]>
  /** 글 하나. 없거나 지운 글이면 TeamsError(NOT_FOUND · DELETED). 서버는 줄 때마다 조회수를 센다 */
  get(id: string): Promise<NewsDetail>
  /** 첨부파일을 내려받을 주소. 5분만 쓸 수 있어 누를 때마다 받는다 */
  fileUrl(file: Attachment): Promise<string>
}
