package com.gdgocdgu.homepage.board;

/** API-BRD-001 조건. board만 필수이고 나머지는 null이면 거르지 않는다. */
public record PostQuery(
        Board board,
        PostCategory category,
        RecruitStatus recruitStatus,
        TeamPart part,
        String keyword,
        PostSort sort,
        Integer page,
        Integer size) {

    /** 아무것도 고르지 않은 전체 탭인지. 소식의 고정 공지는 이때만 보인다. */
    boolean isWholeBoard() {
        return category == null && recruitStatus == null && part == null && (keyword == null || keyword.isBlank());
    }
}
