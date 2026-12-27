package com.gdgocdgu.homepage.project;

/**
 * API-PRJ-001 목록의 한 줄.
 *
 * @param thumbnailUrl 이미지 업로드(PRJ-005) 전이라 항상 null
 */
public record ProjectSummaryResponse(
        String projectId,
        String thumbnailUrl,
        String title,
        String summary,
        String cohort) {

    static ProjectSummaryResponse from(Project project) {
        return new ProjectSummaryResponse(
                project.projectId(), null, project.title(), project.summary(), project.cohort());
    }
}
