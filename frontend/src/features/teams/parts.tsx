import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useAuth } from '@/features/auth/authContext'
import { closingSoon, deadlineLabel, initials, pageWindow, partShort } from './data/rules'
import type { Author, RecruitStatus, TeamPartId, TeamsCategory } from './data/types'
import s from './teams.module.css'

/**
 * 팀원 찾기 화면 조각: 분류 · 상태 · 파트 표시, 예시 안내, 쪽 번호, 팝업(되묻기).
 * 분류 색: 장소색과 같은 구글 4색을 글자 · 테두리에 쓸 때는 흰 바탕 4.5:1 이상으로 짙게 (tokens.css 의 --place-*-text).
 */
const CATEGORY_TONE: Record<TeamsCategory, string> = {
  프로젝트: 'project',
  스터디: 'study',
  소모임: 'club',
  공모전: 'contest',
  기타: 'etc',
}

export function CategoryTag({ category }: { category: TeamsCategory }) {
  return (
    <span className={s.cat} data-tone={CATEGORY_TONE[category]}>
      <span className={s.tagText}>{category}</span>
    </span>
  )
}

export function StatusTag({ status }: { status: RecruitStatus }) {
  return (
    <span className={s.status} data-open={status === '모집중' || undefined}>
      {/* 저장 값은 '모집중', 보이는 글자는 '모집 중' (거르기 단추와 같게) */}
      <span className={s.tagText}>{status === '모집중' ? '모집 중' : status}</span>
    </span>
  )
}

/** 마감까지 남은 날: 'D-5' · '오늘 마감'. 3일 안이면 빨갛게 (마감 임박) */
export function DeadlineTag({ endDate, status, today }: { endDate: string; status: RecruitStatus; today: string }) {
  const label = deadlineLabel(endDate, status, today)
  if (!label) return null
  return (
    <span className={`${s.deadline} num`} data-soon={closingSoon(endDate, status, today) || undefined}>
      <span className={s.tagText}>{label}</span>
    </span>
  )
}

/** 새 글 (24시간 안) */
export function NewTag() {
  return (
    <span className={s.newTag}>새 글</span>
  )
}

/** 이름 동그라미 (이름 뒤 두 글자). 옅은 회색 한 가지 · 글자 13px 이상 (이름마다 다른 파스텔색은 뺐다: 화면 검토 2026-11-05) */
export function Avatar({ author, size = 32 }: { author: Author; size?: number }) {
  return (
    <span className={s.avatar} style={{ width: size, height: size, fontSize: 13 }} aria-hidden="true">
      {initials(author.name)}
    </span>
  )
}

/** 구하는 파트: 'Frontend' 'Backend' 칸. 고르지 않았으면 '파트 무관' */
export function PartTags({ parts, compact = false }: { parts: readonly TeamPartId[]; compact?: boolean }) {
  if (parts.length === 0) return <span className={s.partsAny}>{compact ? '무관' : '파트 무관'}</span>
  return (
    <span className={s.parts} lang="en">
      {parts.map((p) => (
        <span key={p} className={s.part}>
          <span className={s.tagText}>{partShort(p)}</span>
        </span>
      ))}
    </span>
  )
}

/** 예시 화면 안내 (백엔드 연결 전). 로그인하면 글쓰기 · 댓글 · 수정을 직접 해 볼 수 있다고 알려 준다 */
export function SampleNotice({ compact = false }: { compact?: boolean }) {
  const { mode, status } = useAuth()
  return (
    <aside className={s.sample} aria-label="예시 화면 안내">
      <span className="sample-badge">예시</span>
      <p>
        {compact ? (
          '아래 글은 실제 모집 글이 아닌 예시입니다. 쓴 글은 이 탭에만 남고 새로고침하면 사라집니다.'
        ) : (
          <>
            게시판을 준비하는 동안 보여 드리는 예시 화면입니다. 아래 글은 실제 모집 글이 아니고, 새로 쓴 글과 댓글은 이 탭에만 남아 새로고침하면 사라집니다.
          </>
        )}
        {status !== 'member' && (mode === 'example' ? ' 써 보려면 로그인 화면의 [예시 회원으로 로그인]으로 들어오면 됩니다.' : ' 로그인하면 글쓰기와 댓글을 써 볼 수 있습니다.')}
      </p>
    </aside>
  )
}

/** 쪽 번호: 이전 · 숫자 다섯 · 다음 */
export function Pagination({ page, pageCount, onPage }: { page: number; pageCount: number; onPage: (n: number) => void }) {
  if (pageCount <= 1) return null
  return (
    <nav className={s.pager} aria-label="쪽 번호">
      <button type="button" className={s.pageBtn} onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="이전 쪽">
        <Chevron dir="left" />
      </button>
      {pageWindow(page, pageCount).map((n) => (
        <button key={n} type="button" className={`${s.pageBtn} num`} onClick={() => onPage(n)} aria-current={n === page ? 'page' : undefined}>
          {n}
          <span className="visually-hidden">쪽</span>
        </button>
      ))}
      <button type="button" className={s.pageBtn} onClick={() => onPage(page + 1)} disabled={page >= pageCount} aria-label="다음 쪽">
        <Chevron dir="right" />
      </button>
    </nav>
  )
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={s.icon}>
      <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  )
}

export function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={s.icon}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </svg>
  )
}

/**
 * 팝업: 진짜 <dialog> + showModal (바깥은 누를 수 없고 초점이 안에 갇힌다. Esc 로 닫힘, 닫히면 연 버튼으로 초점이 돌아간다).
 * 팝업 안 오류는 팝업 안 글로 보여 준다.
 */
export function Modal({ open, onClose, title, description, children, footer, onSubmit }: { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children?: ReactNode; footer: ReactNode; onSubmit?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()
  useEffect(() => {
    const d = ref.current
    if (!d || typeof d.showModal !== 'function') return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className={s.modal}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <form
        className={s.modalBody}
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onSubmit?.()
        }}
      >
        <h2 id={titleId} className={s.modalTitle}>
          {title}
        </h2>
        {description && (
          <p id={descId} className={s.modalDesc}>
            {description}
          </p>
        )}
        {children}
        <div className={s.modalFoot}>{footer}</div>
      </form>
    </dialog>
  )
}

/** 되묻기 팝업 ('게시글을 삭제할까요?', '작성 중인 내용이 사라집니다.') */
export function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel = '취소', onConfirm, onClose, busy = false, error }: { open: boolean; title: ReactNode; description?: ReactNode; confirmLabel: string; cancelLabel?: string; onConfirm: () => void; onClose: () => void; busy?: boolean; error?: string | null }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      onSubmit={onConfirm}
      title={title}
      description={description}
      footer={
        <>
          <button type="button" className={`btn-secondary btn-sm ${s.lineBtn}`} onClick={onClose}>
            {cancelLabel}
          </button>
          <button type="submit" className="btn-primary btn-sm" disabled={busy}>
            {confirmLabel}
          </button>
        </>
      }
    >
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </Modal>
  )
}
