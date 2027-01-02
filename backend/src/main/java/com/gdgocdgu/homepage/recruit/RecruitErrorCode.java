package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.common.error.ErrorCode;
import org.springframework.http.HttpStatus;

/** 모집 · 지원 영역의 에러 코드. 응답의 code는 상수 이름이고, 명세상 같은 code를 다른 상태로 쓰면 code를 따로 준다. */
public enum RecruitErrorCode implements ErrorCode {

    FORM_NOT_PUBLISHED(HttpStatus.NOT_FOUND, "게시된 지원폼이 없습니다."),
    RECRUITMENT_CLOSED(HttpStatus.CONFLICT, "지원 기간이 아닙니다."),
    FORM_CHANGED(HttpStatus.CONFLICT, "지원폼이 변경되었습니다. 새로고침 후 다시 작성해주세요."),
    APPLICATION_DUPLICATED(HttpStatus.CONFLICT, "이미 제출된 지원서가 있습니다."),
    /** RCT-007 · 008. 메시지에 기수를 넣어 던진다. */
    COHORT_EXISTS(HttpStatus.CONFLICT, "같은 기수의 모집 회차가 이미 있습니다."),
    COHORT_LOCKED(HttpStatus.CONFLICT, "합격자 등록 후에는 기수를 바꿀 수 없습니다."),
    INVALID_STATUS_TRANSITION(HttpStatus.CONFLICT, "현재 상태에서 바꿀 수 없는 상태입니다."),
    /** RCT-008 DRAFT → SCHEDULED. 응답 code는 RCT-002와 같은 FORM_NOT_PUBLISHED지만 상태는 409다. */
    FORM_NOT_PUBLISHED_FOR_SCHEDULE("FORM_NOT_PUBLISHED", HttpStatus.CONFLICT, "지원폼을 먼저 게시해주세요."),
    /** 저장된 평가 기준이 없다(RCT-011 게시 · RCT-014 재채점). */
    CRITERIA_NOT_READY(HttpStatus.CONFLICT, "평가 기준을 먼저 저장해주세요."),
    /** 현재 평가 기준이 게시할 폼에 없는 문항을 쓴다(RCT-011). 재채점(RCT-014)은 메시지를 따로 준다. */
    CRITERIA_QUESTION_MISMATCH(HttpStatus.CONFLICT, "평가 기준이 이 폼에 없는 문항을 참조합니다."),
    /** 현재 기준 버전으로 이미 채점 대기 · 진행 중이다(RCT-014). */
    SCORING_IN_PROGRESS(HttpStatus.CONFLICT, "채점이 진행 중입니다."),
    /** 지원서나 기준 문서 때문에 다시 채점해도 반드시 실패한다(RCT-014). */
    RESCORE_NOT_POSSIBLE(HttpStatus.CONFLICT, "현재 평가 기준으로 채점할 수 없는 지원서입니다."),
    /** 서류 전형이 확정되어 점수를 바꿀 수 없다(RCT-014). 결과 변경 · 확정 해제(RCT-019 · 020)는 메시지를 따로 준다. */
    STAGE_CONFIRMED(HttpStatus.CONFLICT, "서류 전형이 확정되어 재채점할 수 없습니다."),
    /** 결과가 미정인 지원자가 있어 전형을 확정할 수 없다(RCT-020). */
    RESULTS_INCOMPLETE(HttpStatus.CONFLICT, "결과가 정해지지 않은 지원자가 있습니다."),
    /** 모집이 끝나지 않아 지원서가 더 들어올 수 있으므로 서류를 확정할 수 없다(RCT-020). */
    RECRUITMENT_NOT_CLOSED(HttpStatus.CONFLICT, "모집이 끝난 뒤에 서류 결과를 확정할 수 있습니다."),
    /** 없는 변수이거나 그 템플릿에서 못 쓰는 변수다(RCT-023). 메시지에 변수를 넣어 던진다. */
    UNKNOWN_VARIABLE(HttpStatus.BAD_REQUEST, "사용할 수 없는 변수가 있습니다."),
    /** 테스트 메일을 보내지 못했거나 보냈는지 확인하지 못했다(RCT-034). */
    MAIL_SEND_FAILED(HttpStatus.BAD_GATEWAY, "메일을 보내지 못했습니다. 잠시 후 다시 시도해주세요."),
    /** 동아리 Gmail 인증이 끊겨 다시 연결해야 한다(RCT-034). */
    MAIL_AUTH_FAILED(HttpStatus.BAD_GATEWAY, "동아리 Gmail 계정을 다시 연결해야 합니다."),
    /** 서류 합격자가 아니다(RCT-021). */
    NOT_ELIGIBLE(HttpStatus.CONFLICT, "서류 합격자만 면접 일정을 지정할 수 있습니다."),
    /** 면접 결과 메일을 보내 일정을 바꿀 수 없다(RCT-021). */
    RESULT_FIXED(HttpStatus.CONFLICT, "면접 결과 메일을 보내 일정을 바꿀 수 없습니다."),
    SLOT_CONFLICT(HttpStatus.CONFLICT, "같은 시간에 면접관 일정이 겹칩니다."),
    /** 회원으로 등록한 합격자의 지원서는 삭제할 수 없다(RCT-033). */
    ALREADY_REGISTERED(HttpStatus.CONFLICT, "회원으로 등록된 합격자의 지원서는 삭제할 수 없습니다.");

    private final String code;
    private final HttpStatus status;
    private final String defaultMessage;

    RecruitErrorCode(HttpStatus status, String defaultMessage) {
        this(null, status, defaultMessage);
    }

    RecruitErrorCode(String code, HttpStatus status, String defaultMessage) {
        this.code = code;
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    @Override
    public String code() {
        return code == null ? name() : code;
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
