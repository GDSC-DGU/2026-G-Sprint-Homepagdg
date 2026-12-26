package com.gdgocdgu.homepage.recruit.applicant;

import java.time.Instant;
import java.util.Map;

/**
 * 목록 계산에 쓰는 지원서 한 건. 답변은 읽지 않는다.
 *
 * @param aiScore     채점이 끝난(DONE) 지원서의 총점. 아니면 null
 * @param interviewAt 면접 시작 시각. 정하지 않았으면 null
 */
public record ApplicantSummary(
        String aid,
        String name,
        String studentId,
        String major,
        String email,
        String track,
        Instant submittedAt,
        String scoringStatus,
        Double aiScore,
        Map<Stage, StageState> stages,
        Instant interviewAt,
        boolean registered) {

    /** 서류 전형은 모든 지원자, 면접 전형은 서류 합격자가 대상이다. */
    boolean isIn(Stage stage) {
        return stage == Stage.DOCUMENT || stages.get(Stage.DOCUMENT).result() == StageResult.PASS;
    }
}
