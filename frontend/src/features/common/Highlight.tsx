import { Fragment } from 'react'
import { splitHits } from '@/lib/text'
import s from './highlight.module.css'

/** 찾은 말에 옅은 주황을 칠한다 (팀원 찾기 목록 · 검색 결과). words 는 소문자 */
export function Highlight({ text, words }: { text: string; words: readonly string[] }) {
  // 나눈 조각은 순서가 바뀌지 않으므로 순번을 열쇠로 쓴다
  return <>{splitHits(text, words).map((part, i) => (i % 2 ? <mark key={`${i}-${part}`} className={s.hit}>{part}</mark> : <Fragment key={`${i}-${part}`}>{part}</Fragment>))}</>
}
