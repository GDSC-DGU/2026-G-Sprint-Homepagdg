import { ADMIN_SAMPLE } from '../sample'
import { useId, useRef, useState, type CSSProperties, type DragEvent, type ReactNode, type Ref } from 'react'
import { acceptAttr, checkFile, fileSizeLabel, type FileRule } from '../data/common/fileRules'
import type { FileRef } from '../data/common/types'
import { Button } from './Button'
import { IconClip } from './icons'
import s from './controls.module.css'

/**
 * 그림 한 장. object URL 이 사라졌으면(새로고침) 빈 자리 대신 안내 글자를 보여 준다.
 * alt 는 뜻이 있을 때만 (꾸밈이면 '').
 */
export function AdminImage({ src, alt, className, style }: { src: string; alt: string; className?: string; style?: CSSProperties }) {
  const [broken, setBroken] = useState<string | null>(null)
  if (broken === src)
    return (
      <span className={s.imageMissing} role={alt ? 'img' : undefined} aria-label={alt ? `${alt} (그림을 불러오지 못함)` : undefined}>
        {ADMIN_SAMPLE ? '예시 화면이라 새로고침하면 올린 그림이 사라집니다' : '그림을 불러오지 못했습니다. 다시 올려 주세요.'}
      </span>
    )
  return <img src={src} alt={alt} className={className} style={style} loading="lazy" onError={() => setBroken(src)} />
}

export interface FileDropValue {
  url: string
  name: string
}

/** 올린 파일 이름 목록. onRemove 가 있으면 줄마다 [삭제] */
export function FileList({
  files,
  label,
  uploading,
  onRemove,
  removeRef,
  onDownload,
  downloading,
}: {
  files: readonly FileRef[]
  label: string
  uploading?: string | null
  onRemove?: (index: number) => void
  removeRef?: (index: number, el: HTMLButtonElement | null) => void
  onDownload?: (file: FileRef) => void
  /** 내려받을 주소를 묻는 동안 */
  downloading?: boolean
}) {
  if (!files.length && !uploading) return null
  return (
    <ul className={s.files} aria-label={label} data-plain={onRemove ? undefined : true}>
      {files.map((f, i) => (
        <li key={f.fileId} className={s.file}>
          <IconClip />
          <span className={s.fileName}>{f.name}</span>
          <span className={s.fileMeta}>{fileSizeLabel(f.size)}</span>
          {onDownload && (
            <Button variant="secondary" size="xs" aria-label={`${f.name} 다운로드`} aria-disabled={downloading || undefined} onClick={() => !downloading && onDownload(f)}>
              다운로드
            </Button>
          )}
          {onRemove && (
            <Button ref={(el) => removeRef?.(i, el)} variant="ghost" size="xs" aria-label={`${f.name} 삭제`} onClick={() => onRemove(i)}>
              삭제
            </Button>
          )}
        </li>
      ))}
      {uploading && (
        <li className={s.file} role="status">
          <IconClip />
          <span className={s.fileName}>{uploading}</span>
          <span className={s.fileMeta}>올리는 중</span>
        </li>
      )}
    </ul>
  )
}

/**
 * 파일 고르기 + 끌어 놓기 + 미리보기 (대표 이미지 · 추가 이미지 · 첨부파일).
 * - 규칙(형식 · 용량 · 안내 문구)은 data/common/fileRules.ts 의 FILE_RULES 에서 고른다. 맞지 않으면 onSelect 를 부르지 않고 오류 문장
 * - 고른 파일은 onSelect(file) 로 넘긴다 → 화면이 repos.uploads.upload(file, 'postAttachment') 로 올리고 value 를 바꾼다
 * - 여러 개를 받는 칸은 value 를 null 로 두고 before 에 지금까지 올린 목록을, 다 찼으면 full 을 준다 (올리는 칸이 사라진다)
 *
 *   <FileDrop label="대표 이미지" pickLabel="이미지 선택하기" replaceLabel="이미지 바꾸기" rule={FILE_RULES.projectImage}
 *     value={thumb} busy={uploading} onSelect={upload} onClear={() => setThumb(null)} help="JPG, PNG 파일을 5MB까지 올릴 수 있습니다." />
 */
export function FileDrop({
  label,
  rule,
  value,
  onSelect,
  onClear,
  help,
  error,
  optional,
  busy,
  pickLabel = '파일 선택하기',
  replaceLabel = '바꾸기',
  before,
  full,
  headRef,
}: {
  label: string
  rule: FileRule
  value: FileDropValue | null
  onSelect: (file: File) => void
  onClear?: () => void
  help?: ReactNode
  /** 바깥(업로드 실패 등)에서 온 오류 */
  error?: string | null
  /** 비워도 되면 이름표 옆에 '(선택)' */
  optional?: boolean
  busy?: boolean
  pickLabel?: string
  replaceLabel?: string
  /** 올리는 칸 위에 두는 것 (이미 올린 목록) */
  before?: ReactNode
  /** 더 올릴 수 없으면 true */
  full?: boolean
  /** 목록을 다 비웠을 때 초점을 받을 이름표 */
  headRef?: Ref<HTMLSpanElement>
}) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const shown = localError ?? error ?? null
  const describedBy = [shown && `${id}-error`, help && `${id}-help`].filter(Boolean).join(' ') || undefined

  const pick = (file: File | undefined) => {
    if (!file) return
    const problem = checkFile(file, rule)
    setLocalError(problem)
    if (!problem) onSelect(file)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    if (!full && !busy) pick(e.dataTransfer.files[0])
  }

  return (
    <div className={`${s.field} ${s.uploadField}`} role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} ref={headRef} tabIndex={headRef ? -1 : undefined} className={s.label}>
        {label}
        {optional && <span className={s.opt}>(선택)</span>}
      </span>
      <input
        ref={inputRef}
        id={`${id}-input`}
        type="file"
        accept={acceptAttr(rule)}
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {before}
      {value ? (
        <div className={s.preview} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
          <span className={s.previewMedia}>
            <AdminImage src={value.url} alt="" />
          </span>
          <span className={s.previewInfo}>
            <span className={s.fileName}>{value.name}</span>
            <span className={s.previewActions}>
              <Button variant="secondary" size="xs" busy={busy} aria-describedby={describedBy} onClick={() => inputRef.current?.click()}>
                {replaceLabel}
              </Button>
              {onClear && (
                <Button variant="ghost" size="xs" aria-label={`${label} 삭제`} onClick={onClear}>
                  삭제
                </Button>
              )}
            </span>
          </span>
        </div>
      ) : (
        !full && (
          <div
            className={s.drop}
            data-over={over}
            data-invalid={shown ? true : undefined}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
          >
            <span className={s.dropTitle}>여기에 끌어다 놓거나</span>
            {/* 오류가 있으면 첫 오류로 옮길 때 이 버튼에 초점이 간다 (ui/forms.ts) */}
            <Button variant="secondary" busy={busy} data-invalid={shown ? true : undefined} aria-describedby={describedBy} onClick={() => inputRef.current?.click()}>
              {pickLabel}
            </Button>
          </div>
        )
      )}
      {shown && (
        <p id={`${id}-error`} className={s.error}>
          {shown}
        </p>
      )}
      {help && (
        <p id={`${id}-help`} className={s.help}>
          {help}
        </p>
      )}
    </div>
  )
}
