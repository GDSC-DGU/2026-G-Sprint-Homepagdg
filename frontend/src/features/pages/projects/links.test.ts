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

  it('관리자에서 적은 링크: 적은 순서대로, GitHub 저장소는 맨 뒤. 자주 쓰는 이름은 같은 말로', () => {
    const links = [
      { label: 'GitHub', url: 'https://github.com/example/repo' },
      { label: '서비스', url: 'https://x.dev' },
      { label: '데모 영상', url: 'https://youtu.be/x' },
      { label: '발표 자료', url: 'https://x.dev/slides' },
    ]
    expect(projectOutLinks({ links })).toEqual([
      { href: 'https://x.dev', label: '서비스 사용해 보기' },
      { href: 'https://youtu.be/x', label: '시연 영상 보기' },
      { href: 'https://x.dev/slides', label: '발표 자료 보기' },
      { href: 'https://github.com/example/repo', label: 'GitHub에서 코드 보기' },
    ])
    expect(projectOutLinks({ links: [] })).toEqual([])
  })
})
