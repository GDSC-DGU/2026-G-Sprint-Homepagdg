/** 입력칸의 접근성 속성: 오류 · 도움말과 잇는다 */
export const fieldAria = (id: string, error: unknown, more = false) => ({ 'aria-invalid': error ? (true as const) : undefined, 'aria-describedby': error || more ? `${id}-desc` : undefined })
