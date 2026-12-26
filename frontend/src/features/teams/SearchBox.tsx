import { useRef } from 'react'
import { TEAMS_LIST } from '@/content/teams'
import { useTypedSearch } from '@/hooks/useTypedSearch'
import { Icon } from './parts'
import s from './teams.module.css'

/** 모집 글 검색 칸 (치는 대로 찾는다) */
export function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const { text, type, send, clear } = useTypedSearch(value, onChange)
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <form
      role="search"
      className={s.search}
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <Icon name="search" size={22} />
      <input ref={inputRef} type="search" aria-label={TEAMS_LIST.search} placeholder={window.innerWidth < 768 ? TEAMS_LIST.searchShort : TEAMS_LIST.search} value={text} autoComplete="off" enterKeyHint="search" onChange={(e) => type(e.target.value)} />
      {text && (
        <button
          type="button"
          aria-label={TEAMS_LIST.clearSearch}
          onClick={() => {
            clear()
            inputRef.current?.focus()
          }}
        >
          <Icon name="x" />
        </button>
      )}
    </form>
  )
}
