import { describe, expect, it } from 'vitest'
import type { Recruitment } from '../data/recruit/rounds'
import { mailErrors, missingInterview, previewLines, toStored, toView, toggleBold, unknownTokens } from './mailText'
import { emptyRound, fromRound, overlapNotice, roundPatch, timeOptions, toRoundInput, validateRound, type RoundDraft } from './roundForm'

const NOW = Date.parse('2026-12-24T12:00:00+09:00')
const round: Recruitment = {
  rid: 'rct_5',
  cohort: 5,
  title: '5기 일반 멤버 모집',
  status: 'SCHEDULED',
  applyState: 'BEFORE_START',
  applyStartAt: '2027-02-20T09:30:00+09:00',
  applyEndAt: '2027-03-05T23:59:59+09:00',
  tracks: ['FE', 'BE'],
  noticeMarkdown: '',
  applicationCount: 0,
  closedManually: false,
  created: null,
  updated: null,
}
const draft = (x: Partial<RoundDraft> = {}): RoundDraft => ({ ...emptyRound(6), startDate: '2027-09-01', endDate: '2027-09-08', ...x })

describe('모집 회차 입력', () => {
  it('날짜와 시각을 한국 시간으로 합치고, 마감은 그 분의 59초까지', () => {
    expect(toRoundInput(draft({ startTime: '09:30' }))).toMatchObject({ cohort: 6, title: '6기 일반 멤버 모집', applyStartAt: '2027-09-01T09:30:00+09:00', applyEndAt: '2027-09-08T23:59:59+09:00', tracks: ['FE', 'BE', 'AI', 'DESIGN'] })
    expect(fromRound(round)).toMatchObject({ startDate: '2027-02-20', startTime: '09:30', endDate: '2027-03-05', endTime: '23:59' })
    expect(roundPatch(round, toRoundInput(fromRound(round)))).toBeNull()
    expect(roundPatch(round, toRoundInput({ ...fromRound(round), endTime: '18:00' }))).toEqual({ applyEndAt: '2027-03-05T18:00:59+09:00' })
  })

  it('칸 검사: 비운 날짜, 거꾸로 된 기간, 이미 지난 마감', () => {
    expect(validateRound(draft(), null, NOW)).toEqual({})
    expect(validateRound(emptyRound(6), null, NOW)).toEqual({ startDate: '모집을 시작할 날짜를 선택해 주세요.', endDate: '모집을 마감할 날짜를 선택해 주세요.' })
    expect(validateRound(draft({ endDate: '2027-08-01' }), null, NOW).endDate).toBe('시작 시각보다 늦은 날짜를 선택해 주세요.')
    expect(validateRound(draft({ startDate: '2026-11-01', endDate: '2026-11-08' }), null, NOW).endDate).toBe('지금보다 뒤의 날짜를 선택해 주세요.')
  })

  it('겹치는 회차는 알리기만 한다', () => {
    expect(overlapNotice(draft({ startDate: '2027-03-05', endDate: '2027-03-10' }), [round], NOW)).toBe('5기 모집 기간(2027.2.20~3.5)과 겹칩니다.')
    expect(overlapNotice(draft(), [round], NOW)).toBeNull()
  })

  it('시각은 30분마다, 지금 값이 그 사이면 함께', () => {
    expect(timeOptions('09:10').map((o) => o.value)).toEqual(expect.arrayContaining(['00:00', '09:10', '09:30', '23:59']))
    expect(timeOptions('23:59')).toHaveLength(49)
  })
})

describe('메일 문구', () => {
  it("변수는 화면에서 '{이름}', 저장할 때 '{{name}}'", () => {
    const stored = '{{name}}님, {{ cohort }} 면접은 {{interviewAt}}입니다. {{phone}}'
    expect(toView(stored)).toBe('{이름}님, {기수} 면접은 {면접 일시}입니다. {{phone}}')
    expect(toStored(toView(stored))).toBe('{{name}}님, {{cohort}} 면접은 {{interviewAt}}입니다. {{phone}}')
  })

  it('이 메일에서 쓸 수 없는 항목은 저장하지 않는다', () => {
    expect(unknownTokens('{이름} {전화번호} {{phone}}', 'DOC_PASS')).toEqual(['{전화번호}', '{{phone}}'])
    expect(mailErrors('DOC_FAIL', { subject: ' ', body: '{면접 일시}' })).toEqual({ subject: '메일 제목을 입력해 주세요.', body: '이 메일에서 사용할 수 없는 항목입니다: {면접 일시}' })
    expect(mailErrors('DOC_PASS', { subject: '안내', body: '{면접 일시}' })).toEqual({})
    expect(missingInterview('DOC_PASS', '{면접 일시}')).toEqual(['면접 장소'])
    expect(missingInterview('DOC_FAIL', '')).toEqual([])
  })

  it('굵게는 고른 글을 감싸고, 다시 누르면 되돌린다', () => {
    const on = toggleBold('서류에 합격했습니다', 4, 6)
    expect(on).toEqual({ text: '서류에 **합격**했습니다', start: 4, end: 10 })
    expect(toggleBold(on.text, on.start, on.end).text).toBe('서류에 합격했습니다')
  })

  it('미리보기: 예시 값 · 굵게 · 목록. 짝이 없는 별표는 그대로', () => {
    const [a, b, c] = previewLines('**{이름}님** 안녕하세요\n- 장소: {없음}\n별 ** 하나', { 이름: '예시 지원자' })
    expect(a).toEqual({ item: false, pieces: [{ text: '예시 지원자', bold: true, mark: 'sample' }, { text: '님', bold: true }, { text: ' 안녕하세요', bold: false }] })
    expect(b).toEqual({ item: true, pieces: [{ text: '장소: ', bold: false }, { text: '{없음}', bold: false, mark: 'bad' }] })
    expect(c.pieces).toEqual([{ text: '별 ** 하나', bold: false }])
  })
})
