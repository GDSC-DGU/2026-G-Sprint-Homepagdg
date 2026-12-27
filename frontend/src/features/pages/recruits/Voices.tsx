import { useLayoutEffect, useRef, useState } from 'react'
import { RECRUIT_VOICES } from '@/content/recruits'
import { voices, type Voice } from '@/content/story'
import { fill, isShowableVoice } from '@/features/home/homeData'
import { keepPhrases } from '@/lib/text'
import k from './voices.module.css'

const BY_ID = new Map(voices.filter(isShowableVoice).map((v) => [v.id, v]))

/** 공개 동의가 있는 회고만 묶음에 넣는다 */
const GROUPS = RECRUIT_VOICES.groups
  .map((g) => ({ title: g.title, items: g.items.flatMap((x): { line: string; voice: Voice }[] => (BY_ID.has(x.id) ? [{ line: x.line, voice: BY_ID.get(x.id)! }] : [])) }))
  .filter((g) => g.items.length > 0)
const SHOWN = GROUPS.flatMap((g) => g.items.map((x) => x.voice))
const GENS = SHOWN.map((v) => v.generation).filter((g): g is number => typeof g === 'number')

/**
 * 멤버 후기: 세 묶음. 접었을 때는 한 사람에 한 문장, 모두 펼치면 회고 전체.
 * shown = 접었을 때 묶음마다 보일 사람 수 (모집 중에는 지원 방법이 먼저라 한 명씩만).
 * 펼치면 후기 첫 줄이 보이는 자리로, 접으면 버튼이 있던 자리로 맞춘다.
 */
export function Voices({ shown }: { shown: number }) {
  const [all, setAll] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const from = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (from.current === null || !button.current || !list.current) return
    const top = list.current.getBoundingClientRect().top
    if (!all) window.scrollBy({ top: button.current.getBoundingClientRect().top - from.current, behavior: 'instant' })
    else if (top < 0) window.scrollBy({ top: top - 96, behavior: 'instant' })
    from.current = null
  }, [all])
  if (GROUPS.length === 0) return null
  return (
    <section id="voices" className="band" aria-labelledby="voices-title">
      <div className="container">
        <div className="band-head">
          <h2 id="voices-title" className="band-title">
            {RECRUIT_VOICES.title}
          </h2>
          <p className="band-sub">{fill(RECRUIT_VOICES.sub, { from: Math.min(...GENS), to: Math.max(...GENS), n: SHOWN.length })}</p>
        </div>
        <div ref={list} id="voices-list" className={k.groups}>
          {GROUPS.map((g) => (
            <div key={g.title[0]} className={k.group}>
              <h3>
                {g.title.map((line) => (
                  <span key={line}>{line} </span>
                ))}
              </h3>
              <ul>
                {g.items.slice(0, all ? undefined : shown).map(({ line, voice }) => (
                  <li key={voice.id}>
                    <figure className={k.voice}>
                      <blockquote>
                        {all ? (
                          <>
                            {voice.headline && <p>{keepPhrases(voice.headline)}</p>}
                            <p className={voice.headline ? k.rest : undefined}>{keepPhrases(voice.quote)}</p>
                          </>
                        ) : (
                          <p>{keepPhrases(line)}</p>
                        )}
                      </blockquote>
                      <figcaption>
                        <b>{voice.name}</b> {voice.generation ? `${voice.generation}기, ` : ''}
                        {voice.part} 파트
                      </figcaption>
                    </figure>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="band-more">
          <button
            ref={button}
            type="button"
            className="btn-secondary"
            aria-expanded={all}
            aria-controls="voices-list"
            onClick={(e) => {
              from.current = e.currentTarget.getBoundingClientRect().top
              setAll(!all)
            }}
          >
            {all ? RECRUIT_VOICES.less : fill(RECRUIT_VOICES.more, { n: SHOWN.length })}
          </button>
        </div>
      </div>
    </section>
  )
}
