/**
 * 관리자 화면 작은 아이콘 (16px, currentColor). 모두 꾸밈이라 aria-hidden: 뜻은 옆 글자가 말한다.
 */
import type { ReactNode } from 'react'

type P = { className?: string }
const svg = (className: string | undefined, children: ReactNode) => (
  <svg className={className} width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
    {children}
  </svg>
)

export const IconLock = ({ className }: P) =>
  svg(
    className,
    <>
      <rect x="2.8" y="7" width="10.4" height="7.4" rx="1.6" fill="currentColor" />
      <path d="M5.2 7V5.2a2.8 2.8 0 015.6 0V7" stroke="currentColor" strokeWidth="1.6" />
    </>,
  )

export const IconSearch = ({ className }: P) =>
  svg(
    className,
    <>
      <circle cx="7" cy="7" r="4.6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10.4 10.4l3.4 3.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </>,
  )

export const IconClose = ({ className }: P) => svg(className, <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />)

/** 정렬 표시: dir 이 없으면 위아래 둘 다 옅게 */
export const IconSort = ({ className, dir }: P & { dir?: 'asc' | 'desc' }) =>
  svg(
    className,
    <>
      <path d="M5 6.2L8 3l3 3.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity={dir === 'desc' ? 0.25 : dir ? 1 : 0.45} />
      <path d="M5 9.8L8 13l3-3.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity={dir === 'asc' ? 0.25 : dir ? 1 : 0.45} />
    </>,
  )

/** 꺾쇠: 돌아가기 · 앞뒤로 옮기기 · 위아래로 옮기기 · 폰 목록 */
const CHEVRON = { left: 'M10 3.4L5.4 8l4.6 4.6', right: 'M6 3.4L10.6 8 6 12.6', up: 'M3.4 10L8 5.4l4.6 4.6', down: 'M3.4 6L8 10.6 12.6 6' } as const
export const IconChevron = ({ className, dir }: P & { dir: keyof typeof CHEVRON }) => svg(className, <path d={CHEVRON[dir]} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />)

/** 순서 옮기기 */
export const IconArrow = ({ className, dir }: P & { dir: 'up' | 'down' }) => svg(className, <path d={dir === 'up' ? 'M8 13V3M3.8 7.2L8 3l4.2 4.2' : 'M8 3v10M3.8 8.8L8 13l4.2-4.2'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />)
export const IconPlus = ({ className }: P) => svg(className, <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />)
export const IconCheck = ({ className }: P) => svg(className, <path d="M3 8.4l3.2 3.2L13 4.8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />)

/** 첨부파일 클립 */
export const IconClip = ({ className }: P) => svg(className, <path d="M13.4 7.4l-5.6 5.6a3.3 3.3 0 01-4.7-4.7l5.9-5.9a2.2 2.2 0 013.1 3.1l-5.8 5.8a1.1 1.1 0 01-1.6-1.6l5.2-5.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />)

/** 끌어서 옮기는 자리 (점 여섯) */
export const IconGrip = ({ className }: P) =>
  svg(
    className,
    [3.6, 8, 12.4].flatMap((y) => [5.6, 10.4].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.15" fill="currentColor" />)),
  )

/** 사람 (후기 사진이 없을 때) */
export const IconPerson = ({ className }: P) =>
  svg(
    className,
    <>
      <circle cx="8" cy="5.4" r="2.7" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2.9 13.6c.5-2.6 2.5-4 5.1-4s4.6 1.4 5.1 4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </>,
  )

export const IconExternal = ({ className }: P) => svg(className, <path d="M6 3h7v7M13 3L3.5 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />)
