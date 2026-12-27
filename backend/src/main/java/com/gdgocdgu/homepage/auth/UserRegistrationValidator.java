package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;

/** 회원 등록에 필요한 입력값을 검증하고 저장할 값으로 정규화한다. */
final class UserRegistrationValidator {

    private UserRegistrationValidator() {
    }

    static CreateUserRequest validate(CreateUserRequest request) {
        if (request == null || request.name() == null || request.name().isBlank()) {
            throw invalid();
        }

        String studentId = IdentityNormalizer.studentId(request.studentId());
        String email = IdentityNormalizer.email(request.email());
        // 학번은 요청 명세에 맞게 공백 없는 숫자 10자리만 받는다.
        if (studentId == null || !studentId.equals(request.studentId()) || email == null) {
            throw invalid();
        }

        if ((!"ADMIN".equals(request.role()) && !"GENERAL".equals(request.role()))
                || request.cohort() == null || request.cohort() < 1) {
            throw invalid();
        }

        return new CreateUserRequest(request.name().strip(), studentId, email, request.role(), request.cohort());
    }

    private static ApiException invalid() {
        return new ApiException(CommonErrorCode.VALIDATION_FAILED);
    }
}
