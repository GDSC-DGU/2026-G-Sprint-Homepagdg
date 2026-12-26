import { APPLY_STEP1 } from '@/content/apply'
import { RECRUIT_PARTS } from '@/content/recruits'
import type { Applicant, ApplyDraft } from './data/types'
import { APPLICANT_FIELDS, trackLabel, trackPart } from './data/rules'
import { Choices, ErrorText, Optional } from '@/features/form/fields'
import { fieldAria } from '@/features/form/fieldAria'
import f from '@/features/form/fields.module.css'
import s from './apply.module.css'

const HINT: Partial<Record<keyof Applicant, string>> = APPLY_STEP1.hint
const PLACEHOLDER: Partial<Record<keyof Applicant, string>> = APPLY_STEP1.placeholder
/** 오류가 나도 남겨 두는 도움말: 이메일은 결과를 받을 주소라는 것이 중요하다 */
const KEEP_HINT = new Set<keyof Applicant>(['email'])

/** 1단계: 기본 정보와 지원 파트 */
export function StepBasic({ draft, tracks, errorOf, onApplicant, onTrack, onStudentIdBlur }: { draft: ApplyDraft; tracks: readonly string[]; errorOf: (key: string) => string | null; onApplicant: (key: keyof Applicant, value: string) => void; onTrack: (track: string) => void; onStudentIdBlur: () => void }) {
  return (
    <>
      <div className={s.fields}>
        {APPLICANT_FIELDS.map(({ key, label, required }) => {
          const id = `applicant.${key}`
          const error = errorOf(id)
          const hint = error && !KEEP_HINT.has(key) ? undefined : HINT[key]
          return (
            <div key={key} className={s.field}>
              <label htmlFor={id} className={s.label}>
                {label}
                {!required && (
                  <>
                    {' '}
                    <Optional />
                  </>
                )}
              </label>
              <input
                id={id}
                className={f.input}
                value={draft.applicant[key]}
                type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'}
                inputMode={key === 'studentId' ? 'numeric' : key === 'phone' ? 'tel' : undefined}
                autoComplete={key === 'name' ? 'name' : key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'off'}
                maxLength={key === 'studentId' ? undefined : key === 'phone' ? 20 : 100}
                placeholder={PLACEHOLDER[key]}
                required={required}
                {...fieldAria(id, error, !!hint)}
                onChange={(e) => onApplicant(key, key === 'studentId' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value)}
                onBlur={key === 'studentId' ? onStudentIdBlur : undefined}
              />
              {(error || hint) && (
                <p id={`${id}-desc`} className={s.hint}>
                  {error && <ErrorText>{error}</ErrorText>}
                  {hint && <span>{hint}</span>}
                </p>
              )}
            </div>
          )
        })}
      </div>
      <h2 id="track-title" className={s.part}>
        {APPLY_STEP1.part}
      </h2>
      <Choices
        id="track"
        labelId="track-title"
        required
        value={draft.track}
        error={errorOf('track')}
        options={tracks.map((t) => ({ value: t, label: trackLabel(t), desc: RECRUIT_PARTS.items.find((p) => p.id === trackPart(t))?.role }))}
        onChange={onTrack}
      />
    </>
  )
}
