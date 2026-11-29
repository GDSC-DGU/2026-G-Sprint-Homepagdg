package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.time.KstTime;
import com.gdgocdgu.homepage.project.ProjectDetailResponse.LinkResponse;
import java.util.List;

/**
 * API-PRJ-004 응답 data. 시각은 KST(+09:00) 문자열, 없으면 null.
 *
 * @param thumbnail 이미지 업로드(PRJ-005) 전이라 항상 null
 * @param images    이미지 업로드(PRJ-005) 전이라 항상 빈 배열
 * @param createdBy 등록한 운영진의 userId
 * @param updatedBy 마지막으로 수정한 운영진의 userId
 */
public record AdminProjectDetailResponse(
        String projectId,
        String title,
        String summary,
        String description,
        String cohort,
        ThumbnailResponse thumbnail,
        List<ImageResponse> images,
        List<String> members,
        List<LinkResponse> links,
        boolean isPublic,
        String createdAt,
        String createdBy,
        String updatedAt,
        String updatedBy) {

    /** imageId는 PRJ-005에서 문자열 ID로 만든다(명세의 integer는 별도 PR에서 수정). */
    public record ThumbnailResponse(String imageId, String imageUrl) {
    }

    public record ImageResponse(String imageId, String imageUrl, int displayOrder) {
    }

    static AdminProjectDetailResponse from(Project project) {
        return new AdminProjectDetailResponse(
                project.projectId(),
                project.title(),
                project.summary(),
                project.description(),
                project.cohort(),
                null,
                List.of(),
                project.members(),
                project.links().stream().map(link -> new LinkResponse(link.label(), link.url())).toList(),
                project.isPublic(),
                KstTime.format(project.createdAt()),
                project.createdBy(),
                KstTime.format(project.updatedAt()),
                project.updatedBy());
    }
}
