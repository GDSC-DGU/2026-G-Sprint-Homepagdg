import { forwardRef, useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import s from './controls.module.css'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'dangerLine' | 'ghost'
export type ButtonSize = 'lg' | 'md' | 'sm' | 'xs'

function buttonClass(variant: ButtonVariant, size: ButtonSize, block?: boolean, extra?: string) {
  const base = variant === 'primary' || variant === 'danger' ? 'btn-primary' : 'btn-secondary'
  return [base, (size === 'md' || size === 'sm') && 'btn-sm', size === 'sm' && s.sm, size === 'xs' && s.xs, variant === 'danger' && s.danger, variant === 'dangerLine' && s.dangerLine, variant === 'ghost' && s.ghost, block && s.block, s.btn, extra].filter(Boolean).join(' ')
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: 화면의 주 행동 하나 · secondary: 그 밖 · danger: 확인 팝업의 되돌리기 어려운 행동 · dangerLine: 그 확인 팝업을 여는 버튼 (흰 바탕 빨간 글자) · ghost: 테두리 없는 작은 행동 */
  variant?: ButtonVariant
  /** lg 48 (폼의 주 버튼) · md 40 (기본) · sm 36 (선택 줄) · xs 32 (표 안 행 버튼) */
  size?: ButtonSize
  block?: boolean
  /** 처리 중: 글자 앞에 도는 표시, 누를 수 없음 */
  busy?: boolean
  /**
   * 권한 등으로 막혔을 때 이유 (permissions.ts 의 reason).
   * disabled 대신 aria-disabled 로 막아서 키보드 초점이 닿고, 화면 읽기가 이유를 읽는다 (마우스는 title 로 본다).
   */
  disabledReason?: string
  children: ReactNode
}

/**
 * 관리자 버튼. 전역 시안 E 버튼(.btn-primary · .btn-secondary)을 관리자 밀도로 쓴다.
 *   <Button onClick={save} busy={saving}>저장</Button>
 *   <Button variant="secondary" size="xs" onClick={() => edit(row)}>수정</Button>
 *   <Button variant="secondary" disabledReason={can.allowed ? undefined : can.reason}>비활성화</Button>
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', block, busy, disabledReason, className, type = 'button', onClick, children, title, disabled, 'aria-describedby': describedBy, ...rest },
  ref,
) {
  const reasonId = useId()
  const blocked = !!disabledReason
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      className={buttonClass(variant, size, block, className)}
      aria-busy={busy || undefined}
      aria-disabled={blocked || undefined}
      aria-describedby={blocked ? [describedBy, reasonId].filter(Boolean).join(' ') : describedBy}
      title={blocked ? disabledReason : title}
      disabled={disabled || busy}
      onClick={blocked ? (e) => e.preventDefault() : onClick}
    >
      {busy && <span className={s.spinner} aria-hidden="true" />}
      {children}
      {blocked && (
        <span id={reasonId} className="visually-hidden">
          {disabledReason}
        </span>
      )}
    </button>
  )
})

/** 그림만 있는 버튼 (순서 옮기기). label 은 화면 읽기가 읽고 마우스를 올리면 보인다 */
export const IconButton = forwardRef<HTMLButtonElement, Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'type' | 'aria-label' | 'title'> & { label: string }>(function IconButton({ label, children, ...rest }, ref) {
  return (
    <button {...rest} ref={ref} type="button" className={s.icon} aria-label={label} title={label}>
      {children}
    </button>
  )
})

/** 버튼 모양 링크 (사이트 안 이동: 글쓰기 · 등록 화면으로) */
export function ButtonLink({ variant = 'primary', size = 'md', block, className, ...rest }: LinkProps & { variant?: Exclude<ButtonVariant, 'danger' | 'dangerLine'>; size?: ButtonSize; block?: boolean }) {
  return <Link className={buttonClass(variant, size, block, className)} {...rest} />
}
