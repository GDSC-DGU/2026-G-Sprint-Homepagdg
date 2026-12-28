package com.gdgocdgu.homepage.recruit.applicant;

import tools.jackson.databind.JsonNode;

/** API-RCT-027 요청 본문. aids는 "ALL_FINAL_PASS" 또는 aid 배열이다. */
public record MemberRegistrationRequest(JsonNode aids) {
}
