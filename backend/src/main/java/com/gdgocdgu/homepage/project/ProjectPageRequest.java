package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.error.ApiException;
import java.util.List;
import java.util.function.Function;

/**
 * 프로젝트 목록(공개 PRJ-001 · 관리자 PRJ-003)이 함께 쓰는 page · size 검사와 페이지 자르기.
 * page는 0부터 센다. 마지막 페이지를 넘는 page는 오류가 아니라 빈 content.
 */
record ProjectPageRequest(int page, int size) {

    /** null이면 기본값. page &lt; 0, size &lt; 1, size &gt; maxSize 이면 INVALID_PAGE_REQUEST. */
    static ProjectPageRequest of(Integer page, Integer size, int defaultSize, int maxSize) {
        int p = page == null ? 0 : page;
        int s = size == null ? defaultSize : size;
        if (p < 0 || s < 1 || s > maxSize) {
            throw new ApiException(ProjectErrorCode.INVALID_PAGE_REQUEST);
        }
        return new ProjectPageRequest(p, s);
    }

    /** 이미 거르고 정렬한 전체 목록에서 이 페이지만 잘라 응답 항목으로 바꾼다. */
    <T> ProjectPageResponse<T> apply(List<Project> sorted, Function<Project, T> toItem) {
        long from = (long) page * size; // page가 매우 커도 int 넘침이 없도록 long으로 계산
        List<T> content = sorted.stream().skip(from).limit(size).map(toItem).toList();
        int total = sorted.size();
        int totalPages = (total + size - 1) / size;
        return new ProjectPageResponse<>(content, page, size, total, totalPages);
    }
}
