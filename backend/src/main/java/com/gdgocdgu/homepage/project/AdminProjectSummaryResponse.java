package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.time.KstTime;

/**
 * API-PRJ-003 관리자 목록의 한 줄. 시각은 KST(+09:00) 문자열, 없으면 null.
 *
 * @param thumbnailUrl 이미지 업로드(PRJ-005) 전이라 항상 null
 * @param updatedBy    마지막으로 수정한 운영진의 userId
 */
public record AdminProjectSummaryResponse(
        String projectId,
        String thumbnailUrl,
        String title,
        String summary,
        String cohort,
        boolean isPublic,
        String createdAt,
        String updatedAt,
        String updatedBy) {

    static AdminProjectSummaryResponse from(Project project) {
        return new AdminProjectSummaryResponse(
                project.projectId(),
                null,
                project.title(),
                project.summary(),
                project.cohort(),
                project.isPublic(),
                KstTime.format(project.createdAt()),
                KstTime.format(project.updatedAt()),
                project.updatedBy());
    }
}
