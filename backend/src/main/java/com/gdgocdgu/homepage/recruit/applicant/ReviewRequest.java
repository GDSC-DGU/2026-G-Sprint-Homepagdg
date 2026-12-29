package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.common.validation.StrictIntegerDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

/** API-RCT-018 요청 본문. 내 검토 전체를 바꾸므로 생략한 값은 비운다. */
public record ReviewRequest(String memo,
        @JsonDeserialize(using = StrictIntegerDeserializer.class) Integer manualScore) {
}
