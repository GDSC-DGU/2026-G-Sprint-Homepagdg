import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ARCHIVE_SEMINARS } from '@/content/archive'
import type { Seminar } from '@/domain/types'
import { Chips } from '@/features/common/Chips'
import { fill } from '@/features/home/homeData'
import { findSeminars, seminarGenerations, shortDay } from './seminars'
import s from './archive.module.css'

/** 주소: ?view=seminars&gen=2&q=리액트 (보내면 같은 화면이 열린다). gen 이 없으면 전체 */
const GEN = 'gen'
const Q = 'q'
const ALL = 'all'

/** 세미나: 기수 칩 | 검색 → 최근 발표부터 한 줄씩. 자료 주소가 있는 발표는 제목을 누르면 새 창으로 열린다 */
export function SeminarsView({ seminars }: { seminars: readonly Seminar[] }) {
  const [params, setParams] = useSearchParams()
  const gens = useMemo(() => seminarGenerations(seminars), [seminars])
  const picked = gens.find((g) => String(g) === params.get(GEN))
  const urlQ = params.get(Q) ?? ''
  // 찾기 칸은 입력한 글자를 바로 보여 주고, 주소(?q=)에는 뒤따라 적는다.
  // 주소에서 바로 값을 읽으면 주소가 늦게 바뀌어 한글 조합이 깨지고 커서가 끝으로 튄다 (QA 2026-11-05).
  // 내가 적은 값이 주소로 돌아온 것은 건너뛰고, 다른 곳에서 바뀐 주소(검색 창 · 링크)만 칸에 반영한다.
  const [q, setQ] = useState(urlQ)
  const written = useRef<string[]>([])
  useEffect(() => {
    const i = written.current.indexOf(urlQ)
    if (i >= 0) {
      written.current = written.current.slice(i + 1)
      return
    }
    setQ(urlQ)
  }, [urlQ])
  const [limit, setLimit] = useState<number>(ARCHIVE_SEMINARS.first)

  const found = useMemo(() => findSeminars(seminars, picked, q), [seminars, picked, q])
  const shown = found.slice(0, limit)
  const rest = found.length - shown.length

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setLimit(ARCHIVE_SEMINARS.first)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  return (
    <section className={s.seminars} aria-labelledby="seminars-title">
      <h2 id="seminars-title" className="visually-hidden">
        세미나 발표
      </h2>
      <div className={s.tools}>
        <Chips
          label="기수"
          options={[{ value: ALL, label: ARCHIVE_SEMINARS.all }, ...gens.map((g) => ({ value: String(g), label: `${g}기` }))]}
          value={picked === undefined ? ALL : String(picked)}
          onChange={(v) => update(GEN, v === ALL ? '' : v)}
        />
        <form role="search" className={s.search} onSubmit={(e) => e.preventDefault()}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2L21 21" />
          </svg>
          <input
            type="search"
            aria-label={ARCHIVE_SEMINARS.search}
            placeholder={ARCHIVE_SEMINARS.placeholder}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              written.current.push(e.target.value)
              update(Q, e.target.value)
            }}
          />
        </form>
      </div>
      <p className="visually-hidden" role="status">
        발표 {found.length}개
      </p>
      {found.length === 0 ? (
        <div className={s.empty}>
          <p>{ARCHIVE_SEMINARS.empty[0]}</p>
          <p>{ARCHIVE_SEMINARS.empty[1]}</p>
        </div>
      ) : (
        <ul className={s.talks}>
          {shown.map((t) => (
            <li key={t.id} className={s.talk}>
              <h3 className={s.talkTitle}>
                {t.fileUrl ? (
                  <a href={t.fileUrl} target="_blank" rel="noreferrer">
                    {t.title}
                    <span className="visually-hidden"> (발표 자료, 새 창)</span>
                  </a>
                ) : (
                  t.title
                )}
              </h3>
              <p className={s.talkBy}>
                {t.speaker}, {shortDay(t.date)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {rest > 0 && (
        <div className={`band-more ${s.more}`}>
          <button type="button" className="btn-secondary" onClick={() => setLimit(limit + ARCHIVE_SEMINARS.step)}>
            {fill(ARCHIVE_SEMINARS.more, { n: Math.min(rest, ARCHIVE_SEMINARS.step) })}
          </button>
        </div>
      )}
    </section>
  )
}
