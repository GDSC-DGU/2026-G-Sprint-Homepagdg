/**
 * 파일 형식 · 용량 규칙 (명세서 세부 정책의 숫자 · 안내 문구 그대로).
 * FileDrop 부품과 예시 업로드 저장소가 같은 규칙으로 확인한다.
 */
export interface FileRule {
  /** 허용 MIME 타입 */
  accept: readonly string[]
  maxBytes: number
  /** 형식 · 용량이 맞지 않을 때 안내 (명세 문구) */
  message: string
  /** 형식만 틀렸을 때 따로 안내 (명세에 문구가 따로 있을 때) */
  typeMessage?: string
}

const MB = 1024 * 1024
const IMAGE = ['image/jpeg', 'image/png'] as const

export const FILE_RULES = {
  /** 프로젝트 썸네일 · 추가 이미지 (F-PRJ-003 2, API-PRJ-005 의 두 문구) */
  projectImage: { accept: IMAGE, maxBytes: 5 * MB, message: '5MB 이하 이미지만 올릴 수 있어요.', typeMessage: 'JPG, PNG 이미지만 올릴 수 있어요.' },
  /** 홈 활동 사진 (F-OPS-001, API-OPS-003 의 두 문구) */
  homeImage: { accept: IMAGE, maxBytes: 5 * MB, message: '사진은 5MB 이하로 올려 주세요.', typeMessage: 'JPG · PNG 파일만 올릴 수 있어요.' },
  /** 모집 포스터 (F-OPS-001, API-OPS-008) */
  recruitPoster: { accept: IMAGE, maxBytes: 10 * MB, message: '포스터는 10MB 이하로 올려 주세요.', typeMessage: 'JPG · PNG 파일만 올릴 수 있어요.' },
  /** 리뷰 사진 (F-OPS-001, API-OPS-006 · 007) */
  reviewPhoto: { accept: IMAGE, maxBytes: 2 * MB, message: '리뷰 사진은 2MB 이하로 올려 주세요.', typeMessage: 'JPG · PNG 파일만 올릴 수 있어요.' },
  /** 게시글 첨부 (F-BRD-007): 파일당 10MB. 개수는 게시글당 2개 (data/boards/types.ts ATTACHMENT_MAX) */
  postAttachment: { accept: ['application/pdf', ...IMAGE], maxBytes: 10 * MB, message: 'PDF · JPG · PNG 파일만, 10MB 이하로 올릴 수 있어요.' },
} as const satisfies Record<string, FileRule>

export type FileRuleId = keyof typeof FILE_RULES

/** 맞으면 null, 틀리면 안내 문구 */
export function checkFile(file: { type: string; size: number }, rule: FileRule): string | null {
  if (!rule.accept.includes(file.type)) return rule.typeMessage ?? rule.message
  if (file.size > rule.maxBytes) return rule.message
  return null
}

/** '2.4MB' · '320KB' (첨부 목록의 파일 크기) */
export function fileSizeLabel(bytes: number): string {
  if (bytes >= MB) return `${(bytes / MB).toFixed(1).replace(/\.0$/, '')}MB`
  return `${Math.max(1, Math.round(bytes / 1024))}KB`
}

/** input[accept] 값 */
export const acceptAttr = (rule: FileRule) => rule.accept.join(',')
