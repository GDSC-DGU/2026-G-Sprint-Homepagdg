import { useQuery } from '@tanstack/react-query'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { screenById } from '../screens'
import { PageHeader } from '../ui'
import { HomePhotosPanel } from './HomePhotosPanel'
import { PosterPanel } from './PosterPanel'
import { ContentsLoading, LoadError } from './shared'
import s from './contents.module.css'

/**
 * P-ACT-01 사진과 포스터 (F-OPS-001): 홈 첫 화면의 사진 · 지원하기 페이지의 모집 포스터.
 * 명세의 '홈페이지 콘텐츠 관리' 한 화면을 새 디자인에서 둘로 나눴다 (활동 후기는 ReviewsPage). 자료는 한 번에 받는다 (API-OPS-002).
 */
export function PhotosPage() {
  const repos = useAdminRepos()
  const screen = screenById('P-ACT-01')
  const contents = useQuery({ queryKey: adminKeys.section('contents'), queryFn: () => repos.contents.get() })
  return (
    <>
      <PageHeader title={screen.title} description={screen.summary} />
      {contents.isPending ? (
        <ContentsLoading label="사진과 포스터를 불러오는 중입니다." />
      ) : contents.isError || !contents.data ? (
        <LoadError error={contents.error} onRetry={() => void contents.refetch()} />
      ) : (
        <div className={s.panels}>
          <HomePhotosPanel data={contents.data} />
          <PosterPanel data={contents.data} />
        </div>
      )}
    </>
  )
}
