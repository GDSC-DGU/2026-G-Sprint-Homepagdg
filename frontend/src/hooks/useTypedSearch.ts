import { useEffect, useRef, useState } from 'react'

/** 입력이 멈추고 이만큼 뒤에 찾는다 (글자마다 찾지 않게) */
const WAIT_MS = 250

/**
 * 치는 대로 찾는 검색 칸. 치는 글자(text)는 바로 보이고, 잠깐 멈추면 onChange 로 검색어를 보낸다 (Enter 는 send 로 바로).
 * value(주소의 ?q=)가 밖에서 바뀌면(뒤로 가기 · 검색어 삭제하기 · 추천 검색어) 칸도 따라 바뀐다.
 */
export function useTypedSearch(value: string, onChange: (q: string) => void) {
  const [text, setText] = useState(value)
  /** 지금 검색어로 알고 있는 것 (보냈거나 밖에서 받은 것) */
  const known = useRef(value)
  /** 보냈지만 아직 주소에서 돌아오지 않은 검색어. 여기 없는 값이 오면 밖에서 바뀐 것이다 */
  const sent = useRef<string[]>([])
  const timer = useRef(0)
  // 기다리는 사이에 고른 필터를 되돌리지 않도록 늘 마지막 onChange 를 부른다
  const latest = useRef(onChange)
  useEffect(() => {
    latest.current = onChange
  })
  useEffect(() => {
    const i = sent.current.indexOf(value)
    if (i >= 0) {
      sent.current = sent.current.slice(i + 1)
      return
    }
    if (value === known.current) return
    window.clearTimeout(timer.current)
    known.current = value
    setText(value)
  }, [value])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const send = (raw: string) => {
    window.clearTimeout(timer.current)
    const q = raw.trim()
    if (q === known.current) return
    known.current = q
    sent.current.push(q)
    latest.current(q)
  }
  return {
    text,
    send: () => send(text),
    type: (raw: string) => {
      setText(raw)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => send(raw), WAIT_MS)
    },
    clear: () => {
      setText('')
      send('')
    },
  }
}
