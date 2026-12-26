package com.gdgocdgu.homepage.recruit;

/** 지원폼 문항 타입. 파일 타입은 없다(포트폴리오 등은 URL 문항). */
public enum QuestionType {
    SHORT_TEXT(100),
    LONG_TEXT(1000),
    SINGLE_CHOICE(0),
    MULTI_CHOICE(0),
    URL(2048);

    private final int maxLengthCap;

    QuestionType(int maxLengthCap) {
        this.maxLengthCap = maxLengthCap;
    }

    /** 답변 글자 수의 타입별 상한. 저장(RCT-010)과 제출(RCT-005)이 함께 쓴다. 선택형은 글자 수를 보지 않아 0이다. */
    int maxLengthCap() {
        return maxLengthCap;
    }
}
