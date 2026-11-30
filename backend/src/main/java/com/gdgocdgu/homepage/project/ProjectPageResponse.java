package com.gdgocdgu.homepage.project;

import java.util.List;

/** 프로젝트 목록 응답 data (PRJ-001 · 003). page는 0부터 센다. */
public record ProjectPageResponse<T>(
        List<T> content,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}
