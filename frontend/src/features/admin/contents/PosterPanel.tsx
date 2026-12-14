import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { SiteContent } from '../data/contents/types'
import { errorMessage } from '../data/common/errors'
import { FILE_RULES } from '../data/common/fileRules'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'
import { AdminImage, Button, Panel, useToast } from '../ui'
import { IconErrorMark } from '../ui/icons'
import { ChangeLine } from './shared'
import { useFilePicker } from './useFilePicker'
import s from './contents.module.css'

/**
 * 모집 포스터 (F-OPS-001, API-OPS-008): Recruits 모집 안내(P-RCT-01)의 모집 일정 이미지.
 * 포스터는 모집 회차마다 있다. 바꾸는 회차는 지금 회차 하나 = 모집 회차 목록(API-RCT-006)의 맨 앞 (2026-12-14 결정).
 * [이미지 변경]으로 고르면 바로 올라가고 바뀐다. JPG · PNG 10MB 이하. 변경자 · 시각 표시.
 * 포스터가 없으면 Recruits 에는 지원 기간 안내만 보인다.
 */
export function PosterPanel({ data }: { data: SiteContent }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const current = useQuery({ queryKey: adminKeys.section('contents', 'currentRecruitment'), queryFn: () => repos.contents.currentRecruitment() })
  const rid = current.data?.rid

  const change = async (file: File) => {
    if (!rid) return
    setError(null)
    setUploading(true)
    try {
      await repos.contents.setPoster(rid, file)
      toast.success('모집 포스터를 바꿨습니다. Recruits 모집 안내에 새 포스터가 보입니다.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setUploading(false)
    }
  }
  const picker = useFilePicker(FILE_RULES.recruitPoster, (f) => void change(f), setError)
  // 다른 회차의 포스터는 이 자리에 보이지 않는다 (지금 회차 것만)
  const poster = data.recruitmentPoster && data.recruitmentPoster.recruitmentId === rid ? data.recruitmentPoster : null
  const noRound = current.isSuccess && !current.data

  return (
    <Panel
      title="모집 포스터"
      description={<ChangeLine stamp={data.lastModified.recruitmentPoster} prefix={current.data ? <>{`${current.data.title} · `}</> : undefined} />}
      actions={
        <>
          <Button variant="secondary" busy={uploading || current.isPending} disabledReason={noRound ? '모집 회차가 없어 포스터를 올릴 수 없습니다. 모집 회차를 먼저 만들어 주세요.' : undefined} onClick={picker.open}>
            {poster ? '이미지 변경' : '이미지 등록'}
          </Button>
          {picker.input}
        </>
      }
    >
      {(error || current.isError) && (
        <p className={s.alert} role="alert">
          <IconErrorMark />
          {error ?? errorMessage(current.error)}
        </p>
      )}
      <div className={s.poster}>
        {poster ? (
          <figure className={s.posterMedia}>
            <AdminImage src={poster.imageUrl} alt={current.data ? `${current.data.title} 포스터` : '모집 포스터'} />
          </figure>
        ) : (
          <p className={s.posterEmpty}>포스터가 없습니다</p>
        )}
        <ul className={s.facts}>
          <li>Recruits 모집 안내 화면에 보이는 모집 일정 이미지입니다. 지금 모집 회차의 포스터만 바꿉니다.</li>
          <li>JPG · PNG, 10MB 이하. 새 이미지를 고르면 바로 바뀝니다.</li>
          <li>{poster ? '포스터가 없으면 Recruits에는 지원 기간 안내만 보입니다.' : '지금은 포스터가 없어 Recruits에 지원 기간 안내만 보입니다.'}</li>
        </ul>
      </div>
    </Panel>
  )
}
