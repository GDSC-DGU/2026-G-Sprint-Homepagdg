package com.gdgocdgu.homepage.board;

/** 팀원 찾기 글의 모집 상태. 저장하지 않고 {@link Post#recruitStatus}가 종료일과 작성자 마감 여부로 정한다. */
public enum RecruitStatus {
    RECRUITING,
    CLOSED
}
