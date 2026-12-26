package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ErrorCode;
import org.springframework.http.HttpStatus;

enum AuthErrorCode implements ErrorCode {

    INVALID_GOOGLE_TOKEN(HttpStatus.UNAUTHORIZED, "Google 인증 확인 불가. 다시 로그인해 주세요."),
    GOOGLE_ACCOUNT_NOT_LINKED(HttpStatus.FORBIDDEN, "연결되지 않은 Google 계정. 초대 링크로 계정 먼저 연결해 주세요."),
    GOOGLE_ACCOUNT_ALREADY_LINKED(HttpStatus.CONFLICT, "이미 다른 계정에 연결된 Google 계정"),
    USER_INACTIVE(HttpStatus.FORBIDDEN, "비활성화된 사용자. 운영진에게 문의해주세요."),
    INVITATION_UNAVAILABLE(HttpStatus.GONE, "사용할 수 없는 초대 링크. 운영진에게 재발송을 요청해 주세요."),
    INVITATION_RESEND_TOO_SOON(HttpStatus.TOO_MANY_REQUESTS, "초대 메일은 1분 간격으로 재발송 가능"),
    MAIL_SEND_FAILED(HttpStatus.BAD_GATEWAY, "초대 메일 발송 실패. 잠시 후 다시 시도해 주세요."),
    INVALID_ORIGIN(HttpStatus.FORBIDDEN, "허용되지 않은 요청"),
    // 아래 넷은 갱신(API-AUTH-002)에서 쓴다. 프론트는 401이면 로그아웃 상태로 바꾼다.
    REFRESH_TOKEN_REQUIRED(HttpStatus.UNAUTHORIZED, "다시 로그인해 주세요."),
    INVALID_REFRESH_TOKEN(HttpStatus.UNAUTHORIZED, "로그인 정보 확인 불가. 다시 로그인해 주세요."),
    SESSION_EXPIRED(HttpStatus.UNAUTHORIZED, "로그인 시간 만료. 다시 로그인해 주세요."),
    SESSION_REVOKED(HttpStatus.UNAUTHORIZED, "로그인이 해제됨. 다시 로그인해 주세요."),
    STUDENT_ID_ALREADY_EXISTS(HttpStatus.CONFLICT, "이미 등록된 학번"),
    EMAIL_ALREADY_EXISTS(HttpStatus.CONFLICT, "이미 등록된 이메일"),
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "사용자를 찾을 수 없음"),
    USER_ALREADY_UNLINKED(HttpStatus.CONFLICT, "이미 Google 계정 연결이 해제된 회원입니다. 필요하면 초대 메일을 재발송해 주세요."),
    USER_ALREADY_LINKED(HttpStatus.CONFLICT, "이미 Google 계정이 연결된 회원이에요. 계정을 바꾸려면 먼저 연결을 해제해 주세요.");

    private final HttpStatus status;
    private final String defaultMessage;

    AuthErrorCode(HttpStatus status, String defaultMessage) {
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
