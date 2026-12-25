package com.gdgocdgu.homepage.board;

import java.util.List;
import java.util.function.Function;

/** 관리자 글 · 댓글 목록 응답 data (BRD-011 · 012). page는 0부터 센다. */
public record AdminPageResponse<T>(
        List<T> content,
        int page,
        int size,
        long totalElements,
        int totalPages) {

    /** 이미 거르고 정렬한 전체 목록에서 이 페이지만 잘라 응답 항목으로 바꾼다. 마지막 페이지를 넘으면 빈 content. */
    static <S, T> AdminPageResponse<T> of(List<S> sorted, int page, int size,
            Function<List<S>, List<T>> toItems) {
        List<T> content = toItems.apply(sorted.stream().skip((long) page * size).limit(size).toList());
        return new AdminPageResponse<>(content, page, size, sorted.size(), (sorted.size() + size - 1) / size);
    }
}
