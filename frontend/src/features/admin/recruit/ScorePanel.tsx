import { errorMessage, useAdminRepos } from '../data'
import { SCORING_LABEL, type ApplicationDetail, type ScoringStatus } from '../data/recruit/applications'
import { Panel, StatusBadge, formatDateTimeLong, useToast } from '../ui'
import { IconAlert } from '../ui/icons'
import { useAction } from './hooks'
import { Button, TableBox } from './badges'
import s from './recruit.module.css'

const STEPS: ScoringStatus[] = ['PENDING', 'RUNNING', 'DONE']

/**
 * AI 점수 (F-RCT-004 · 005, API-RCT-014 · 016): 총점(0~100, 소수 1자리) · 항목별 단계(0~5) · 가중치 · 점수 · 근거,
 * 채점 상태 '대기 → 분석 중 → 완료 / 산정 실패', 평가 기준 버전 · 모델 · 산정 시각, [다시 채점](지금 평가 기준으로).
 * 서류 전형이 확정되면 다시 채점할 수 없다.
 */
export function ScorePanel({ a }: { a: ApplicationDetail }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const rescore = useAction(() => repos.recruit.rescoreApplication(a.aid))
  const sc = a.scoring
  const inProgress = sc.status === 'PENDING' || sc.status === 'RUNNING'
  const oldVersion = sc.status === 'DONE' && sc.criteriaVersion !== null && sc.criteriaVersion !== a.criteriaVersion
  const blocked =
    a.criteriaVersion === 0
      ? '평가 기준을 먼저 저장해 주세요.'
      : inProgress
        ? '채점 중입니다. 끝난 뒤 다시 채점할 수 있습니다.'
        : a.locks.DOCUMENT.locked
          ? '서류 전형이 확정되어 다시 채점할 수 없습니다.'
          : undefined

  const run = async () => {
    try {
      await rescore.run()
      toast.success(`${a.applicant.name}의 지원서를 지금 평가 기준(v${a.criteriaVersion})으로 다시 채점합니다. 전형 결과는 바뀌지 않습니다.`)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const current = sc.status === 'FAILED' ? 'DONE' : sc.status
  return (
    <Panel
      title="AI 점수"
      description="AI 채점 참고 점수입니다. 합격 여부는 운영진이 정합니다."
      actions={
        <Button variant="secondary" size="xs" busy={rescore.pending} disabledReason={rescore.pending ? undefined : blocked} onClick={() => void run()}>
          다시 채점
        </Button>
      }
    >
      <ol className={s.steps} aria-label="채점 상태">
        {STEPS.map((st) => {
          const passed = STEPS.indexOf(st) < STEPS.indexOf(current)
          return (
            <li
              key={st}
              className={s.step}
              data-state={st === current ? (sc.status === 'FAILED' ? 'failed' : 'current') : passed ? 'passed' : undefined}
              aria-current={st === current ? 'step' : undefined}
            >
              {st === 'DONE' && sc.status === 'FAILED' ? SCORING_LABEL.FAILED : SCORING_LABEL[st]}
              {st === current && <span className="visually-hidden"> (지금 상태)</span>}
            </li>
          )
        })}
      </ol>

      {sc.status === 'DONE' && sc.totalScore !== null && (
        <>
          <p className={s.totalScore}>
            <span className="num">{sc.totalScore}</span>
            <span className={s.totalOf}> / 100점</span>
          </p>
          {oldVersion && (
            <p className={s.warnLine}>
              <StatusBadge tone="warning">이전 기준</StatusBadge>
              평가 기준 v{sc.criteriaVersion}로 채점한 점수입니다 (지금 v{a.criteriaVersion}). [다시 채점]으로 새 기준을 적용할 수 있습니다.
            </p>
          )}
          <TableBox label="항목별 점수">
            <table className={s.simpleTable}>
              <caption className="visually-hidden">항목별 점수와 근거</caption>
              <thead>
                <tr>
                  <th scope="col">항목</th>
                  <th scope="col" className={s.numCol}>
                    단계
                  </th>
                  <th scope="col" className={s.numCol}>
                    점수
                  </th>
                  <th scope="col">근거</th>
                </tr>
              </thead>
              <tbody>
                {sc.items.map((it) => (
                  <tr key={it.itemId}>
                    <th scope="row" className={s.nowrap}>
                      {it.name}
                    </th>
                    <td className={`${s.numCol} ${s.nowrap}`}>
                      <span className="num">{it.level}</span> / 5
                    </td>
                    <td className={`${s.numCol} ${s.nowrap}`}>
                      <span className="num">{it.score}</span> / <span className="num">{it.weight}</span>
                    </td>
                    <td className={s.reasonCell}>{it.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableBox>
        </>
      )}
      {inProgress && (
        <div className={s.scoreWait}>
          <p>{sc.status === 'RUNNING' ? '지원서를 채점하는 중입니다.' : '채점 차례를 기다리는 중입니다.'}</p>
          <p className={s.muted}>오래 머물면 시스템이 다시 채점 대기열에 넣습니다. 점수가 없어도 결과는 정할 수 있습니다.</p>
        </div>
      )}
      {sc.status === 'FAILED' && (
        <div className={s.failBox} role="note">
          <IconAlert className={s.noticeIcon} />
          <div>
            <p className={s.failBoxTitle}>점수를 산정하지 못했습니다</p>
            {sc.failReason && <p>{sc.failReason}</p>}
            <p className={s.muted}>[다시 채점]으로 지금 평가 기준(v{a.criteriaVersion})으로 다시 채점할 수 있습니다. 점수가 없어도 결과는 정할 수 있습니다.</p>
          </div>
        </div>
      )}

      <dl className={s.trace}>
        <div>
          <dt>평가 기준</dt>
          <dd>{sc.criteriaVersion !== null ? `v${sc.criteriaVersion}` : '-'}</dd>
        </div>
        <div>
          <dt>모델</dt>
          <dd>{sc.model ?? '-'}</dd>
        </div>
        <div>
          <dt>산정 시각</dt>
          <dd>{sc.scoredAt ? formatDateTimeLong(sc.scoredAt) : '-'}</dd>
        </div>
      </dl>
    </Panel>
  )
}
