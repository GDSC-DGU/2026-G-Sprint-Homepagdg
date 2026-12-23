import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { SiteContent } from '../data/contents/types'
import { errorMessage } from '../data/common/errors'
import { FILE_RULES } from '../data/common/fileRules'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { adminPath } from '../screens'
import { AdminImage, Button, ButtonLink, Facts, Panel, formatPeriod, useToast } from '../ui'
import { changedBy } from './changed'
import { useFilePicker } from './useFilePicker'
import s from './contents.module.css'

/**
 * 모집 포스터 (F-OPS-001, API-OPS-008): 지원하기 페이지의 모집 안내에 보이는 그림.
 * 포스터는 모집 회차마다 있다. 바꾸는 회차는 지금 회차 하나 = 모집 회차 목록(API-RCT-006)의 맨 앞 (2026-12-14 결정).
 * 고르면 바로 올라가고 바뀐다. JPG · PNG 10MB 이하. 삭제하는 API 는 없다 (바꾸기만).
 */
export function PosterPanel({ data }: { data: SiteContent }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const current = useQuery({ queryKey: adminKeys.section('contents', 'currentRecruitment'), queryFn: () => repos.contents.currentRecruitment() })
  const round = current.data
  // 다른 회차의 포스터는 이 자리에 보이지 않는다 (지금 회차 것만)
  const poster = data.recruitmentPoster && data.recruitmentPoster.recruitmentId === round?.rid ? data.recruitmentPoster : null

  const change = async (file: File) => {
    if (!round) return
    setError(null)
    setUploading(true)
    try {
      await repos.contents.setPoster(round.rid, file)
      toast.success(poster ? '모집 포스터를 바꿨습니다.' : '모집 포스터를 등록했습니다.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setUploading(false)
    }
  }
  const picker = useFilePicker(FILE_RULES.recruitPoster, (f) => void change(f), setError)
  const noRound = current.isSuccess && !round
  const problem = error ?? (current.isError ? errorMessage(current.error) : null)

  return (
    <Panel title="모집 포스터">
      <div className={s.poster}>
        <div className={s.posterMedia} data-empty={!poster || undefined}>
          {poster ? <AdminImage src={poster.imageUrl} alt={`${round?.title ?? '모집'} 포스터`} /> : '포스터 없음'}
        </div>
        <div className={s.posterText}>
          <p className={s.note}>지원하기 페이지의 지원 안내에 표시됩니다. JPG, PNG 파일을 10MB까지 올릴 수 있습니다.</p>
          {noRound ? (
            <p>포스터는 모집 회차마다 올립니다. 모집 회차를 먼저 만들어 주세요.</p>
          ) : (
            <Facts
              items={[
                round && ['모집 회차', round.title],
                round && ['모집 기간', formatPeriod(round.applyStartAt, round.applyEndAt)],
                poster && data.lastModified.recruitmentPoster && ['마지막 수정', changedBy(data.lastModified.recruitmentPoster)],
              ]}
            />
          )}
          {problem && (
            <p className={s.alert} role="alert">
              {problem}
            </p>
          )}
          <div>
            {noRound ? (
              <ButtonLink variant="secondary" to={adminPath.recruitRounds}>
                모집 회차로 가기
              </ButtonLink>
            ) : (
              <Button variant="secondary" busy={uploading || current.isPending} disabled={!round} onClick={picker.open}>
                {poster ? '다른 포스터로 바꾸기' : '포스터 등록하기'}
              </Button>
            )}
            {picker.input}
          </div>
        </div>
      </div>
    </Panel>
  )
}
