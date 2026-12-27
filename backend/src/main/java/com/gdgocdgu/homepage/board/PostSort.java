package com.gdgocdgu.homepage.board;

/** 게시글 목록 정렬. DEADLINE은 모집 중인 글을 종료일이 가까운 순으로 먼저, 나머지는 최신순. */
public enum PostSort {
    LATEST,
    DEADLINE,
    VIEWS
}
