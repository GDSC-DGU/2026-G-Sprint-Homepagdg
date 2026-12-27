import { errorMessage } from '../data/common/errors'
import { Button, EmptyState, Panel } from '../ui'
import s from './contents.module.css'

/** 사진과 포스터 · 활동 후기가 같이 쓰는 작은 부품 */

/** 불러오는 동안의 판 두 개 */
export function ContentsLoading({ label }: { label: string }) {
  return (
    <div className={s.panels}>
      <p className="visually-hidden" role="status">
        {label}
      </p>
      {['홈 사진', '모집 포스터'].map((title) => (
        <Panel key={title} title={title}>
          <div className={s.skeleton} aria-hidden="true">
            <span style={{ width: '72%' }} />
            <span style={{ width: '54%' }} />
            <span style={{ width: '63%' }} />
          </div>
        </Panel>
      ))}
    </div>
  )
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyState
        title={errorMessage(error)}
        action={
          <Button variant="secondary" onClick={onRetry}>
            다시 불러오기
          </Button>
        }
      />
    </div>
  )
}
