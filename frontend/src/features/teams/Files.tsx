import { useState } from 'react'
import { TEAMS_ERRORS, TEAMS_POST } from '@/content/teams'
import { ErrorText } from '@/features/form/fields'
import { fill } from '@/features/home/homeData'
import { startDownload } from '@/lib/download'
import { errorText } from './data/repository'
import { sizeLabel } from './data/rules'
import type { Attachment } from './data/types'
import { Icon } from './parts'
import s from './teams.module.css'

/** 첨부파일. 받을 주소는 누를 때 저장소에 묻는다 (서버 주소는 5분만 쓸 수 있다) */
export function Files({ files, urlOf }: { files: readonly Attachment[]; urlOf: (file: Attachment) => Promise<string> }) {
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)
  const download = async (file: Attachment) => {
    if (busy) return
    setBusy(true)
    setFailed('')
    try {
      startDownload(await urlOf(file), file.name)
    } catch (e) {
      setFailed(errorText(e, fill(TEAMS_ERRORS.downloadFailed, { file: file.name })))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={s.files} aria-labelledby="files-title">
      <h2 id="files-title">{TEAMS_POST.files}</h2>
      <ul className={s.fileList}>
        {files.map((f) => (
          <li key={f.id}>
            <Icon name="doc" size={22} />
            <b>{f.name}</b>
            <span>{sizeLabel(f.size)}</span>
            <button type="button" className="btn-plain" aria-label={`${f.name} ${TEAMS_POST.download}`} aria-disabled={busy || undefined} onClick={() => void download(f)}>
              {TEAMS_POST.download}
            </button>
          </li>
        ))}
      </ul>
      <p role="alert">{failed && <ErrorText>{failed}</ErrorText>}</p>
    </section>
  )
}
