package com.gdgocdgu.homepage.recruit.applicant;

/** API-RCT-020 요청 본문. reason은 해제할 때만 필요하다. */
public record StageLockRequest(Boolean locked, String reason) {
}
