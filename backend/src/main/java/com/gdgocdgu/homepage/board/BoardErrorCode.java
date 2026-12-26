package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.error.ErrorCode;
import org.springframework.http.HttpStatus;

/** 게시판 영역의 에러 코드. 없는 글은 공통 NOT_FOUND를 쓴다. */
public enum BoardErrorCode implements ErrorCode {

    POST_DELETED(HttpStatus.GONE, "삭제된 게시글입니다."),
    NOT_AUTHOR(HttpStatus.FORBIDDEN, "본인이 작성한 글만 수정하거나 삭제할 수 있습니다."),
    ADMIN_ONLY_CATEGORY(HttpStatus.FORBIDDEN, "공지, 세션, 행사는 관리자 페이지에서만 작성할 수 있습니다."),
    /** 운영진이 회원 글을 고치려 함(BRD-017). */
    MEMBER_POST(HttpStatus.FORBIDDEN, "회원이 쓴 글은 삭제만 할 수 있습니다."),
    PERIOD_REQUIRED(HttpStatus.BAD_REQUEST, "세션과 행사는 기간을 입력해 주세요."),
    RECRUIT_PERIOD_ENDED(HttpStatus.BAD_REQUEST, "모집 기간이 끝난 글은 종료일을 바꿔야 모집 중으로 바꿀 수 있습니다."),
    INVALID_ATTACHMENT(HttpStatus.BAD_REQUEST, "첨부파일을 찾을 수 없습니다."),
    INVALID_FILE(HttpStatus.BAD_REQUEST, "PDF, JPG, PNG 파일만 10MB까지 올릴 수 있습니다."),
    FILE_NOT_FOUND(HttpStatus.NOT_FOUND, "파일을 찾을 수 없습니다.");

    private final HttpStatus status;
    private final String defaultMessage;

    BoardErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    @Override
    public String code() {
        return name();
    }

    @Override
    public HttpStatus status() {
        return status;
    }

    @Override
    public String defaultMessage() {
        return defaultMessage;
    }
}
