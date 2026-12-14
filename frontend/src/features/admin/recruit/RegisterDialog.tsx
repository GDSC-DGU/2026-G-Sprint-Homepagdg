import { sampleOnly } from '../sample'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { adminKeys, errorMessage, useAdminRepos } from '../data'
import { REGISTER_STATUS_LABEL, type ApplicationRow, type RegisterResponse, type RegisterStatus } from '../data/recruit/applications'
import { adminPath } from '../screens'
import { Dialog, StatusBadge, formatNumber, type BadgeTone } from '../ui'
import { Button, DialogError, TableBox } from './badges'
import { useAction } from './hooks'
import s from './recruit.module.css'

const STATUS_TONE: Record<RegisterStatus, BadgeTone> = { CREATED: 'success', ALREADY_MEMBER: 'muted', INVITATION_FAILED: 'warning', FAILED: 'danger' }
/** 최종 합격자 한 번에 불러오는 수 (한 회차 규모보다 넉넉히) */
const ALL = 500

/**
 * 최종 합격자 사용자 등록 (P-ARC-09, F-RCT-010, API-RCT-027). 면접 전형을 확정한 뒤, 최종 합격자 전체를 한 번에 일반 회원으로 만든다.
 * 같은 학번 또는 이메일의 회원이 있으면 '이미 회원'으로 건너뛰고, 다시 눌러도 안전하다. 회원마다 Google 계정 연결 초대 메일이 간다.
 * 초대 메일이 실패한 사람은 사용자 관리에서 다시 보낸다 (API-AUTH-006). 운영진 지정도 사용자 관리에서 따로.
 */
export function RegisterDialog({ rid, cohort, onClose }: { rid: string; cohort: number; onClose: () => void }) {
  const repos = useAdminRepos()
  const query = { stage: 'INTERVIEW' as const, result: 'PASS' as const, pageSize: ALL }
  const rows = useQuery({ queryKey: adminKeys.section('recruit', 'applications', rid, query), queryFn: () => repos.recruit.listApplications(rid, query) })
  const run = useAction(() => repos.recruit.registerMembers(rid, 'ALL_FINAL_PASS'))
  const [result, setResult] = useState<RegisterResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const people = rows.data?.items ?? []

  const submit = async () => {
    setError(null)
    try {
      setResult(await run.run())
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={result ? '합격자 사용자 등록 결과' : '최종 합격자 사용자 등록'}
      description={
        result
          ? undefined
          : `최종 합격자를 ${cohort}기 일반 회원으로 등록하고, Google 계정 연결 초대 메일을 보냅니다. 같은 학번 또는 이메일의 회원이 있으면 건너뜁니다.${sampleOnly(' 예시 화면이라 실제로 메일을 보내지 않습니다.')}`
      }
      footer={
        result ? (
          <Button onClick={onClose}>닫기</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={run.pending}>
              취소
            </Button>
            <Button busy={run.pending} disabledReason={run.pending ? undefined : !rows.data ? '최종 합격자를 불러오는 중입니다.' : people.length === 0 ? '최종 합격자가 없습니다.' : undefined} onClick={() => void submit()}>
              {formatNumber(people.length)}명 등록
            </Button>
          </>
        )
      }
    >
      {result ? (
        <Result result={result} people={people} />
      ) : rows.isError ? (
        <DialogError message={errorMessage(rows.error)} />
      ) : !rows.data ? (
        <p role="status">최종 합격자를 불러오는 중입니다…</p>
      ) : (
        <>
          <TableBox label="최종 합격자">
            <table className={s.simpleTable}>
              <caption className={s.tableCaption}>최종 합격자 {formatNumber(people.length)}명</caption>
              <thead>
                <tr>
                  <th scope="col">이름</th>
                  <th scope="col">학번</th>
                  <th scope="col">학과</th>
                </tr>
              </thead>
              <tbody>
                {people.map((r) => (
                  <tr key={r.aid}>
                    <th scope="row">{r.name}</th>
                    <td className="num">{r.maskedStudentId}</td>
                    <td>{r.major}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableBox>
          <p className={`${s.muted} ${s.sendNote}`}>등록한 회원은 일반 회원 · Google 연결 대기로 만들어집니다. 등록을 마치면 최종 결과 메일을 보낼 수 있습니다.</p>
          <DialogError message={error} />
        </>
      )}
    </Dialog>
  )
}

function Result({ result, people }: { result: RegisterResponse; people: ApplicationRow[] }) {
  const nameOf = (aid: string) => people.find((p) => p.aid === aid)?.name ?? aid
  const c = result.counts
  return (
    <div className={s.resultBox}>
      <p className="visually-hidden" role="status">
        등록을 마쳤습니다. 등록 {c.created}명, 이미 회원 {c.alreadyMember}명, 초대 메일 실패 {c.invitationFailed}명, 실패 {c.failed}명.
      </p>
      <ul className={s.statTiles} aria-label="등록 결과">
        <li>
          <span className={s.statLabel}>등록 완료</span>
          <span className={`num ${s.statValue}`}>{formatNumber(c.created)}</span>
        </li>
        <li>
          <span className={s.statLabel}>이미 회원</span>
          <span className={`num ${s.statValue}`}>{formatNumber(c.alreadyMember)}</span>
        </li>
        <li data-tone={c.invitationFailed + c.failed ? 'danger' : undefined}>
          <span className={s.statLabel}>초대 실패 · 실패</span>
          <span className={`num ${s.statValue}`}>{formatNumber(c.invitationFailed + c.failed)}</span>
        </li>
      </ul>
      <TableBox label="등록 결과">
        <table className={s.simpleTable}>
          <caption className="visually-hidden">사람마다 등록 결과</caption>
          <thead>
            <tr>
              <th scope="col">이름</th>
              <th scope="col">결과</th>
              <th scope="col">사유</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((i) => (
              <tr key={i.aid}>
                <th scope="row" className={s.nowrap}>
                  {nameOf(i.aid)}
                </th>
                <td>
                  <StatusBadge tone={STATUS_TONE[i.status]}>{REGISTER_STATUS_LABEL[i.status]}</StatusBadge>
                </td>
                <td className={s.reasonCell}>{i.reason ?? <span className={s.dash}>-</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableBox>
      {c.invitationFailed > 0 && (
        <p className={s.muted}>
          초대 메일이 실패한 회원은{' '}
          <Link className="link-go" to={adminPath.users}>
            사용자 관리
          </Link>
          에서 초대 메일을 다시 보내 주세요.
        </p>
      )}
      {c.created + c.alreadyMember + c.invitationFailed > 0 && <p className={s.muted}>이제 지원자 목록 면접 전형 탭에서 최종 결과 메일을 보낼 수 있습니다.</p>}
    </div>
  )
}
