import { describe, expect, it } from 'vitest'
import { WORD_JOINER, excerpt, keepHyphenated, linkParts, keepParticle, splitHits, utf8Bytes } from './text'

describe('keepHyphenated', () => {
  it('영문 하이픈 낱말의 하이픈 뒤에 낱말 이음표를 넣는다', () => {
    expect(keepHyphenated('4기 G-Sprint 프로젝트')).toBe(`4기 G-${WORD_JOINER}Sprint 프로젝트`)
    expect(keepHyphenated('GitHub GDSC-DGU')).toBe(`GitHub GDSC-${WORD_JOINER}DGU`)
  })

  it('보이는 글자는 그대로다 (이음표만 빼면 같은 글)', () => {
    const s = 'G-Sprint 킥오프 · 팀 회의'
    expect(keepHyphenated(s).replaceAll(WORD_JOINER, '')).toBe(s)
  })

  it('한글 · 숫자 기간 · 띄어 쓴 하이픈은 건드리지 않는다', () => {
    for (const s of ['2026.08~09', '중간 - 기말', '3-4월', '휴회']) expect(keepHyphenated(s)).toBe(s)
  })
})

describe('keepParticle', () => {
  it('닫는 괄호 바로 뒤의 조사만 붙인다', () => {
    expect(keepParticle('정기 세션(화요일 18:00)에 참석')).toBe(`정기 세션(화요일 18:00)${WORD_JOINER}에 참석`)
    expect(keepParticle('학과(전공), (선택) 이유')).toBe('학과(전공), (선택) 이유')
  })
})

describe('utf8Bytes', () => {
  it('영문 · 숫자는 1, 한글은 3, 이모지는 4 바이트', () => {
    expect(utf8Bytes('')).toBe(0)
    expect(utf8Bytes('React 19')).toBe(8)
    expect(utf8Bytes('팀원')).toBe(6)
    expect(utf8Bytes('🙂')).toBe(4)
    expect(utf8Bytes('가'.repeat(100))).toBe(300)
  })
})

describe('검색 결과 글', () => {
  it('찾은 말이 앞쪽에 있으면 그대로, 뒤쪽에 있으면 그 앞 낱말부터 보여 준다', () => {
    const long = '매주 수요일 저녁에 모여서 운영체제와 네트워크 질문을 하나씩 풀고 답변은 노션에 정리합니다.'
    expect(excerpt(long, ['수요일'], 20)).toBe(long)
    expect(excerpt(long, [], 20)).toBe(long)
    const cut = excerpt(long, ['노션'], 20)
    expect(cut.startsWith('… ')).toBe(true)
    expect(cut.indexOf('노션')).toBeLessThan(12)
    expect(long.endsWith(cut.slice(2))).toBe(true)
  })

  it('찾은 말만 홀수 번째로 나눈다 (대소문자 무시, 특수 문자도 그대로)', () => {
    expect(splitHits('Flutter 앱과 flutter 웹', ['flutter'])).toEqual(['', 'Flutter', ' 앱과 ', 'flutter', ' 웹'])
    expect(splitHits('C++ (입문)', ['c++', '('])).toEqual(['', 'C++', ' ', '(', '입문)'])
    expect(splitHits('그대로', [])).toEqual(['그대로'])
  })
})

describe('linkParts: 본문의 주소를 링크로', () => {
  const links = (text: string) => linkParts(text).filter((x) => x.link).map((x) => x.text)

  it('주소 앞뒤의 글자는 그대로 두고, 이어 붙이면 원래 글이다', () => {
    const text = '신청: https://gdg.community.dev/e/abc?x=1#top (오늘까지)\n문의는 http://example.com.'
    expect(links(text)).toEqual(['https://gdg.community.dev/e/abc?x=1#top', 'http://example.com'])
    expect(linkParts(text).map((x) => x.text).join('')).toBe(text)
  })

  it('붙여 쓴 조사와 문장 부호는 주소에 넣지 않고, http(s) 가 아니면 링크가 아니다', () => {
    expect(links('(https://example.com/a), https://example.com/b에서')).toEqual(['https://example.com/a', 'https://example.com/b'])
    expect(links('javascript:alert(1) ftp://example.com example.com https://')).toEqual([])
    expect(linkParts('주소 없음')).toEqual([{ text: '주소 없음', link: false }])
  })
})
