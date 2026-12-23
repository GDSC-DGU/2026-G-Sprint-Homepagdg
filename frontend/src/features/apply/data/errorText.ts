import { APPLY_ERRORS } from '@/content/apply'
import { ApplyError } from './repository'

/**
 * 제출하지 못했을 때 버튼 위에 적는 문장. 코드를 아는 실패는 우리 문장으로, 입력 오류는 어느 칸인지 서버가 말해 주므로 서버 문장으로.
 * 마감(RECRUITMENT_CLOSED)은 화면 전체를 바꾸므로 여기서 다루지 않는다.
 */
export function applyErrorText(e: unknown, mail: string): string {
  const code = e instanceof ApplyError ? e.code : ''
  if (code === 'APPLICATION_DUPLICATED') return APPLY_ERRORS.duplicated.replace('{mail}', mail)
  if (code === 'FORM_CHANGED') return APPLY_ERRORS.formChanged
  if (code === 'VALIDATION_FAILED') return (e as ApplyError).message || APPLY_ERRORS.invalid
  return APPLY_ERRORS.failed
}
