package com.gdgocdgu.homepage.project;

import java.util.List;

/**
 * API-PRJ-002 응답 data.
 *
 * @param thumbnailUrl 이미지 업로드(PRJ-005) 전이라 항상 null
 * @param images       이미지 업로드(PRJ-005) 전이라 항상 빈 배열
 */
public record ProjectDetailResponse(
        String projectId,
        String title,
        String summary,
        String description,
        String cohort,
        String thumbnailUrl,
        List<ImageResponse> images,
        List<String> members,
        List<LinkResponse> links) {

    public record ImageResponse(String imageUrl, int displayOrder) {
    }

    public record LinkResponse(String label, String url) {
    }

    static ProjectDetailResponse from(Project project) {
        return new ProjectDetailResponse(
                project.projectId(),
                project.title(),
                project.summary(),
                project.description(),
                project.cohort(),
                null,
                List.of(),
                project.members(),
                project.links().stream().map(link -> new LinkResponse(link.label(), link.url())).toList());
    }
}
