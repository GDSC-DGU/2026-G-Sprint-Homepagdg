package com.gdgocdgu.homepage.recruit.applicant;

/** 지원서의 전형 하나 (applications/{aid}.stages.{stage}). resultFixed는 결과 메일 발송 성공으로 고정된 상태다. */
public record StageState(StageResult result, boolean resultFixed, String mailStatus) {
}
