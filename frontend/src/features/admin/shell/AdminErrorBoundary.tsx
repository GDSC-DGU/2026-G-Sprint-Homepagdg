import { ADMIN_SAMPLE } from '../sample'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import s from './admin.module.css'

/**
 * 관리자 화면에서 그리다 오류가 나면 흰 화면 대신 안내 (2단계가 seed 모양을 바꾸다 옛 데이터와 어긋날 때가 많다).
 * '예시 데이터 초기화'로 대개 풀린다. resetKey(주소)가 바뀌면 오류를 지우고 다시 그린다.
 */
export class AdminErrorBoundary extends Component<{ children: ReactNode; resetKey?: string; onResetData: () => Promise<void> | void }, { error: Error | null; key?: string }> {
  state: { error: Error | null; key?: string } = { error: null, key: this.props.resetKey }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  static getDerivedStateFromProps(props: { resetKey?: string }, state: { error: Error | null; key?: string }) {
    if (props.resetKey !== state.key) return { error: null, key: props.resetKey }
    return null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) console.error('[admin]', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className={s.box} role="alert">
        <h1 className={s.boxTitle}>화면을 불러오지 못했습니다</h1>
        <p>{ADMIN_SAMPLE ? '예시 데이터가 어긋났을 수 있습니다. 새로 고침해도 같으면 예시 데이터를 초기화해 주세요.' : '새로 고침해도 같은 화면이 나오면 개발 담당 운영진에게 알려 주세요.'}</p>
        <p>
          <code>{this.state.error.message}</code>
        </p>
        <div className={s.boxActions}>
          <button type="button" className="btn-primary btn-sm" onClick={() => window.location.reload()}>
            새로 고침하기
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={async () => {
              await this.props.onResetData()
              this.setState({ error: null })
            }}
          >
            {ADMIN_SAMPLE ? '예시 데이터 초기화' : '데이터 초기화'}
          </button>
        </div>
      </div>
    )
  }
}
