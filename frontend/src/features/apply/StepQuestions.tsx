import { APPLY_STEP2 } from '@/content/apply'
import { fill } from '@/features/home/homeData'
import { keepParticle } from '@/lib/text'
import type { ApplyDraft, FormQuestion } from './data/types'
import { fullUrl, isHttpUrl, maxLengthOf, overBy, qKey } from './data/rules'
import { Choices, ErrorText, Optional } from '@/features/form/fields'
import { fieldAria } from '@/features/form/fieldAria'
import f from '@/features/form/fields.module.css'
import s from './apply.module.css'

function Question({ q, no, value, error, onChange, onLeave }: { q: FormQuestion; no: number; value: string | string[] | undefined; error: string | null; onChange: (value: string | string[]) => void; onLeave: () => void }) {
  const id = qKey(q.questionId)
  const text = typeof value === 'string' ? value : ''
  const max = maxLengthOf(q)
  const long = q.type === 'LONG_TEXT'
  const count = long && max ? fill(APPLY_STEP2.count, { n: text.trim().length.toLocaleString(), max: max.toLocaleString() }) : ''
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={s.question}>
        {no}. {keepParticle(q.title)}
        {!q.required && (
          <>
            {' '}
            <Optional />
          </>
        )}
      </h2>
      {q.description && (
        <p id={`${id}-more`} className={s.more}>
          {q.description}
        </p>
      )}
      <div className={s.answer}>
        {q.type === 'SINGLE_CHOICE' || q.type === 'MULTI_CHOICE' ? (
          <Choices
            id={id}
            labelId={`${id}-title`}
            required={q.required}
            multi={q.type === 'MULTI_CHOICE'}
            value={value ?? (q.type === 'MULTI_CHOICE' ? [] : '')}
            error={error}
            options={(q.options ?? []).map((o) => ({ value: o, label: o }))}
            onChange={(v) => {
              if (q.type === 'SINGLE_CHOICE') return onChange(v)
              const list = Array.isArray(value) ? value : []
              onChange(list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
            }}
          />
        ) : (
          <>
            {long ? (
              <textarea id={id} className={f.input} rows={max && max > 500 ? 8 : 6} value={text} aria-labelledby={`${id}-title`} aria-required={q.required} {...fieldAria(id, error, !!count)} onChange={(e) => onChange(e.target.value)} />
            ) : (
              <input
                id={id}
                className={f.input}
                value={text}
                type="text"
                inputMode={q.type === 'URL' ? 'url' : undefined}
                autoCapitalize={q.type === 'URL' ? 'none' : undefined}
                autoComplete="off"
                placeholder={q.type === 'URL' ? APPLY_STEP2.url : undefined}
                aria-labelledby={`${id}-title`}
                aria-required={q.required}
                {...fieldAria(id, error)}
                onChange={(e) => onChange(e.target.value)}
                onBlur={() => {
                  // 'github.com/이름' 으로 적으면 앞에 https:// 를 붙여 준다
                  if (q.type !== 'URL' || !text.trim()) return
                  const url = fullUrl(text)
                  if (url !== text && isHttpUrl(url)) onChange(url)
                  // 바로 다음 단추를 누를 때 오류 줄이 생기며 단추가 밀리지 않게 잠깐 늦춘다
                  setTimeout(onLeave, 250)
                }}
              />
            )}
            {(error || count) && (
              <div id={`${id}-desc`} className={s.foot}>
                <span>{error && <ErrorText>{error}</ErrorText>}</span>
                {count && (
                  <span className={s.count} data-over={overBy(q, text) > 0 || undefined}>
                    {count}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}

/** 2단계: 게시된 문항 (단답형 · 장문형 · 하나 고르기 · 여러 개 고르기 · 주소) */
export function StepQuestions({ questions, draft, errorOf, onAnswer, onLeave }: { questions: readonly FormQuestion[]; draft: ApplyDraft; errorOf: (key: string) => string | null; onAnswer: (questionId: string, value: string | string[]) => void; onLeave: (key: string) => void }) {
  return (
    <div className={s.questions}>
      {questions.map((q, i) => (
        <Question key={q.questionId} q={q} no={i + 1} value={draft.answers[q.questionId]} error={errorOf(qKey(q.questionId))} onChange={(v) => onAnswer(q.questionId, v)} onLeave={() => onLeave(qKey(q.questionId))} />
      ))}
    </div>
  )
}
