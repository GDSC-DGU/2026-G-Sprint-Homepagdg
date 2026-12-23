import type { LogoCrop, PartExample, PartText } from '@/content/recruits'
import type { Project, ProjectImage } from '@/domain/types'
import { projectCover, projectLogo } from '@/features/pages/projects/exhibit'

/**
 * 파트 옆에 두는 지난 프로젝트. 어떤 작품을 보일지는 content/recruits.ts 에 적고(로고를 자를 자리까지 정해야 해서), 여기서는 자료와 맞춘다.
 * recruits.test.ts 가 id · 로고 파일 · 자를 자리가 맞는지 확인한다.
 */
export const exampleLogo = (p: Pick<Project, 'cover' | 'images'>, crop: Pick<LogoCrop, 'from'>): ProjectImage | undefined => (crop.from === 'cover' ? projectCover(p) : projectLogo(p))

/** 공개 프로젝트에 있고 그림을 보여 줄 수 있는 것만 */
export function partExamples(part: Pick<PartText, 'examples'>, projects: readonly Project[]): { example: PartExample; project: Project }[] {
  return part.examples.flatMap((example) => {
    const project = projects.find((p) => p.id === example.project)
    return project && exampleLogo(project, example.logo) ? [{ example, project }] : []
  })
}
