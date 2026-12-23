import { describe, expect, it } from 'vitest'
import { projectHref, projectOutLinks } from './links'

describe('프로젝트 링크', () => {
  it('상세 주소', () => {
    expect(projectHref('artrun')).toBe('/archive/artrun')
  })

  it('바깥 링크: 서비스 → 시연 영상(여럿이면 번호) → 공개 저장소. 개인 저장소는 걸지 않는다', () => {
    const p = { url: 'https://x.dev', demo: ['https://y/1', 'https://y/2'], repo: 'https://github.com/GDSC-DGU/a' }
    expect(projectOutLinks(p, () => true).map((l) => l.label)).toEqual(['서비스 사용해 보기', '시연 영상 보기', '시연 영상 2 보기', 'GitHub에서 코드 보기'])
    expect(projectOutLinks({ repo: 'https://github.com/someone/a' }, () => false)).toEqual([])
  })
})
