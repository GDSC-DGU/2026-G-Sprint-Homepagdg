package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.error.ErrorCode;
import org.springframework.http.HttpStatus;

/** 프로젝트 영역의 에러 코드. 없는 프로젝트는 공통 NOT_FOUND를 쓴다. */
public enum ProjectErrorCode implements ErrorCode {

    INVALID_PAGE_REQUEST(HttpStatus.BAD_REQUEST, "페이지 정보가 올바르지 않습니다.");

    private final HttpStatus status;
    private final String defaultMessage;

    ProjectErrorCode(HttpStatus status, String defaultMessage) {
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
