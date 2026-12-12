/**
 * 지원서 react-query 키. 따로 둔 까닭: 머리말 · 홈 · 지원 안내의 모집 상태(hooks/useRecruitStatus.ts)가
 * 지원서 페이지와 같은 '현재 모집'(API-RCT-001) 응답을 나눠 쓰되, 예시 저장소(sampleRepository)까지 공개 첫 JS 에 끌어오지 않게.
 */
export const applyKeys = {
  all: ['apply'] as const,
  current: ['apply', 'current'] as const,
  form: (rid: string) => ['apply', 'form', rid] as const,
}
