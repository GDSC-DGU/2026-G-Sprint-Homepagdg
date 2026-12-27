package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.validation.StrictIntegerDeserializer;
import com.gdgocdgu.homepage.common.validation.StrictStringDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

/** API-AUTH-010 사용자 등록 요청 본문. */
public record CreateUserRequest(
        @JsonDeserialize(using = StrictStringDeserializer.class) String name,
        @JsonDeserialize(using = StrictStringDeserializer.class) String studentId,
        @JsonDeserialize(using = StrictStringDeserializer.class) String email,
        @JsonDeserialize(using = StrictStringDeserializer.class) String role,
        @JsonDeserialize(using = StrictIntegerDeserializer.class) Integer cohort) {
}
