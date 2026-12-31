package com.gdgocdgu.homepage.recruit.applicant;

/** API-RCT-021 응답. noticeRequired는 서류 합격 메일로 알린 일정이 바뀌어 운영진이 따로 알려야 하는지다. */
public record InterviewResponse(String aid, String interviewAt, boolean noticeRequired) {
}
