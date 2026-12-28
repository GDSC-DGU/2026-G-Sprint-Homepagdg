package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.common.validation.StrictIntegerDeserializer;
import java.util.List;
import tools.jackson.databind.annotation.JsonDeserialize;

/** API-RCT-021 요청 본문. interviewers는 면접관 userId다. */
public record InterviewRequest(String startAt,
        @JsonDeserialize(using = StrictIntegerDeserializer.class) Integer durationMin,
        String location, List<String> interviewers) {
}
