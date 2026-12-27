import { describe, expect, it } from 'vitest'
import { PROJECTS } from '@/content'
import type { ProjectImage } from '@/domain/types'
import { exhibitRank, projectCover, projectLogo } from './exhibit'

const img = (src: string, extra: Partial<ProjectImage> = {}): ProjectImage => ({ src, alt: src, kind: 'screen', width: 960, height: 600, source: 'https://raw.githubusercontent.com/GDSC-DGU/x/main/a.png', teamCleared: false, ...extra })

describe('그림 고르기', () => {
  it('팀 확인 전 그림은 설정에 따라 숨긴다', () => {
    const p = { cover: img('projects/a.webp') }
    expect(projectCover(p, true)?.src).toBe('projects/a.webp')
    expect(projectCover(p, false)).toBeUndefined()
  })

  it('볼거리 순서: 화면 + 서비스 → 화면이나 서비스 → 로고 → 그림 없음', () => {
    const logo = img('l.webp', { kind: 'logo' })
    expect([{ cover: img('a.webp'), url: 'https://x' }, { cover: img('a.webp') }, { cover: logo }, {}].map((p) => exhibitRank(p))).toEqual([0, 1, 2, 3])
  })
})

describe('로고', () => {
  it('표지가 로고면 표지, 아니면 images 의 첫 로고, 없으면 없다', () => {
    const logo = img('logo.webp', { kind: 'logo' })
    expect(projectLogo({ cover: logo })).toBe(logo)
    expect(projectLogo({ cover: img('promo.webp', { kind: 'promo' }), images: [img('arch.webp', { kind: 'diagram' }), logo] })).toBe(logo)
    expect(projectLogo({ cover: img('promo.webp', { kind: 'promo' }) })).toBeUndefined()
    expect(projectLogo({})).toBeUndefined()
  })

  it('팀 확인 전 로고는 숨김 설정이면 빠진다', () => {
    const logo = img('logo.webp', { kind: 'logo', teamCleared: false })
    expect(projectLogo({ images: [logo] }, false)).toBeUndefined()
    expect(projectLogo({ images: [logo] }, true)).toBe(logo)
  })

  it('실제 데이터: 표지를 소개 그림으로 바꾼 작품도 로고는 남는다 (토닥이 · Mind Cursor · Wave · Tigo)', () => {
    for (const id of ['todai', 'mind-cursor', 'wave', 'tigo']) {
      const p = PROJECTS.find((x) => x.id === id)!
      expect(projectCover(p)?.kind, id).toBe('promo')
      expect(projectLogo(p)?.kind, id).toBe('logo')
    }
  })
})
