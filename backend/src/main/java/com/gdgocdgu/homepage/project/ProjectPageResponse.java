package com.gdgocdgu.homepage.project;

import java.util.List;

/** API-PRJ-001 응답 data. page는 0부터 센다. */
public record ProjectPageResponse(
        List<ProjectSummaryResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}
