/**
 * 글자 대신 쓰는 작은 그림 (hallmark 30a: 유니코드 글자 · 이모지를 아이콘으로 쓰지 않는다).
 * - Chevron: 줄 · 띠 전체가 링크일 때 오른쪽 끝 칸에 두는 꺾쇠 (글자 뒤에 붙이지 않는다, hallmark 63)
 * 색은 글자색(currentColor)을 따르고, 읽기 프로그램은 건너뛴다.
 */
export function Chevron({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
