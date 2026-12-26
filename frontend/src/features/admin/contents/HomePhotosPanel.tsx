import { useEffect, useRef, useState } from 'react'
import { HOME_IMAGE_MAX, HOME_IMAGE_MIN, moveItem } from '../data/contents/mockRepository'
import type { HomeImage, SiteContent } from '../data/contents/types'
import { errorMessage } from '../data/common/errors'
import { FILE_RULES } from '../data/common/fileRules'
import { useAdminRepos } from '../data/useAdminData'
import { AdminImage, Button, IconButton, Panel, useConfirm, useToast } from '../ui'
import { IconChevron } from '../ui/icons'
import { changedText } from './changed'
import { useFilePicker } from './useFilePicker'
import s from './contents.module.css'

/**
 * 홈 사진 (F-OPS-001, API-OPS-003~005): 홈 첫 화면에서 넘어가는 순서대로.
 * - [사진 추가하기]: JPG · PNG 5MB 이하, 최대 8장, 맨 뒤에 붙는다 (파일을 바로 보낸다, API-OPS-003)
 * - 순서: 앞 · 뒤 화살표, 누르는 즉시 전체 순서를 저장 (여러 번 눌러도 순서대로 저장되게 줄 세움)
 * - [삭제]: 확인 후 빠짐, 한 장은 남긴다
 * API 에 사진 설명이 없어 'N번째 사진'으로 부른다 (2026-12-14 결정). 설명 칸은 API 가 생기면 더한다.
 */
export function HomePhotosPanel({ data }: { data: SiteContent }) {
  const repos = useAdminRepos()
  const toast = useToast()
  const confirm = useConfirm()
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')

  // 순서 바꾸기: 화면은 바로 바꾸고(낙관적), 저장은 한 줄로 세워 차례대로 (늦게 끝난 요청이 새 순서를 덮지 않게)
  const [order, setOrder] = useState<string[] | null>(null)
  const chain = useRef(Promise.resolve())
  const inFlight = useRef(0)
  const byId = new Map(data.images.map((i) => [i.imageId, i]))
  const shownIds = order && order.length === data.images.length && order.every((id) => byId.has(id)) ? order : data.images.map((i) => i.imageId)
  const images = shownIds.map((id) => byId.get(id)!)
  // 마지막 저장까지 끝나고 새 목록을 받으면 화면 순서를 저장된 순서에 맡긴다
  // (저장이 끝난 순간이 아니라 새 목록이 온 뒤에: 옛 순서가 잠깐 보이지 않게)
  useEffect(() => {
    if (inFlight.current === 0) setOrder(null)
  }, [data.images])

  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const listRef = useRef<HTMLOListElement>(null)
  const refFor = (key: string) => (el: HTMLButtonElement | null) => {
    if (el) buttons.current.set(key, el)
    else buttons.current.delete(key)
  }

  const move = (index: number, to: number) => {
    const next = moveItem(shownIds, index, to)
    const id = shownIds[index]
    setOrder(next)
    setAnnounce(`${index + 1}번째 사진을 ${to + 1}번째로 옮겼습니다.`)
    // 옮긴 카드의 같은 버튼으로 초점 (끝에 닿아 그 버튼이 막히면 반대쪽 버튼)
    const dir = to < index ? 'prev' : 'next'
    const edge = (dir === 'prev' && to === 0) || (dir === 'next' && to === next.length - 1)
    requestAnimationFrame(() => buttons.current.get(`${id}:${edge ? (dir === 'prev' ? 'next' : 'prev') : dir}`)?.focus())
    inFlight.current++
    chain.current = chain.current
      .then(() => repos.contents.reorderImages(next))
      .catch((e: unknown) => {
        toast.error(errorMessage(e))
        setOrder(null)
      })
      .finally(() => {
        inFlight.current--
      })
  }

  const add = async (file: File) => {
    setUploadError(null)
    setUploading(file.name)
    try {
      const added = await repos.contents.addImage(file)
      toast.success(`사진을 추가했습니다. 홈에서 ${added.sortOrder}번째로 표시됩니다.`)
    } catch (e) {
      setUploadError(errorMessage(e))
    } finally {
      setUploading(null)
    }
  }
  const picker = useFilePicker(FILE_RULES.homeImage, (f) => void add(f), setUploadError)

  const count = data.images.length
  const full = count >= HOME_IMAGE_MAX

  const remove = async (image: HomeImage, index: number) => {
    if (count <= HOME_IMAGE_MIN) {
      toast.info('사진은 한 장 이상 있어야 합니다. 다른 사진을 추가한 뒤 삭제해 주세요.')
      return
    }
    const ok = await confirm({ title: `${index + 1}번째 사진을 삭제할까요?`, body: '홈에서 바로 사라집니다. 삭제하면 되돌릴 수 없습니다.', confirmLabel: '사진 삭제하기', tone: 'danger' })
    if (!ok) return
    setDeleting(image.imageId)
    try {
      await repos.contents.deleteImage(image.imageId)
      toast.success('사진을 삭제했습니다.')
      // 지운 카드의 버튼이 사라지므로 목록으로 초점
      listRef.current?.focus()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setDeleting(null)
    }
  }

  return (
    <Panel
      title="홈 사진"
      actions={
        <>
          <Button busy={!!uploading} disabledReason={full ? `사진은 ${HOME_IMAGE_MAX}장까지 추가할 수 있습니다. 한 장을 삭제한 뒤 추가해 주세요.` : undefined} onClick={picker.open}>
            사진 추가하기
          </Button>
          {picker.input}
        </>
      }
    >
      <p className={s.note}>
        홈 첫 화면에서 번호 순서대로 넘어갑니다. JPG, PNG 사진을 최대 {HOME_IMAGE_MAX}장, 장당 5MB까지 추가할 수 있습니다.
        <br />
        가로로 긴 사진을 권장합니다. 화살표로 순서를 바꾸면 바로 저장됩니다.
      </p>
      {uploadError && (
        <p className={s.alert} role="alert">
          {uploadError}
        </p>
      )}
      <p className="visually-hidden" role="status">
        {announce}
      </p>
      <ol ref={listRef} tabIndex={-1} className={s.images} aria-label={`홈 사진 ${images.length}장, 넘어가는 순서`}>
        {images.map((img, i) => (
          <li key={img.imageId} className={s.imageCard}>
            <span className={s.media}>
              <AdminImage src={img.imageUrl} alt={`${i + 1}번째 사진`} />
              <span className={s.order} aria-hidden="true">
                {i + 1}
              </span>
            </span>
            <span className={s.imageActions}>
              <IconButton ref={refFor(`${img.imageId}:prev`)} label={`${i + 1}번째 사진 앞으로`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                <IconChevron dir="left" />
              </IconButton>
              <IconButton ref={refFor(`${img.imageId}:next`)} label={`${i + 1}번째 사진 뒤로`} disabled={i === images.length - 1} onClick={() => move(i, i + 1)}>
                <IconChevron dir="right" />
              </IconButton>
              <Button variant="ghost" size="xs" busy={deleting === img.imageId} aria-label={`${i + 1}번째 사진 삭제`} onClick={() => void remove(img, i)}>
                삭제
              </Button>
            </span>
          </li>
        ))}
        {uploading && (
          <li className={s.uploadingCard} role="status">
            올리는 중
          </li>
        )}
      </ol>
      <p className={s.count}>
        최대 {HOME_IMAGE_MAX}장 중 {count}장을 추가했습니다.{full && ' 다른 사진을 넣으려면 먼저 한 장을 삭제해 주세요.'} {changedText(data.lastModified.images)}
      </p>
    </Panel>
  )
}
