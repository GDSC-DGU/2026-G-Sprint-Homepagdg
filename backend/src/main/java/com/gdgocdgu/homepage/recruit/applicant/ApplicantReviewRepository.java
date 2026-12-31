package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/** 운영진 심사 쓰기 (RCT-018 · 019 · 020). 메서드 하나가 트랜잭션 하나라 일부만 저장되지 않는다. */
public interface ApplicantReviewRepository {

    /** 내 검토를 저장한다(작성자별로 하나). 지원서가 없거나 삭제됐으면 NOT_FOUND. */
    void saveReview(String aid, String memo, Integer manualScore, AuthenticatedMember reviewer, Instant now);

    /**
     * 결과를 바꾸고 이력을 남긴다. 바꿀 수 없는 지원서는 건너뛰고 사유를 돌려준다(순서는 {@code changes}와 같다).
     * 회차가 없으면 NOT_FOUND, 전형이 확정됐으면 STAGE_CONFIRMED.
     */
    List<ResultChangeResponse.Skipped> changeResults(String rid, Stage stage, Map<String, StageResult> changes,
            AuthenticatedMember actor, Instant now);

    /**
     * 전형을 확정하고 그 전형의 지원서마다 이력을 남긴다. 이미 확정됐으면 바꾸지 않고 지금 상태를 돌려준다.
     * 회차가 없으면 NOT_FOUND, 미정인 지원자가 있거나 서류 확정 전에 면접을 확정하면 RESULTS_INCOMPLETE,
     * 모집이 끝나기 전에 서류를 확정하면 RECRUITMENT_NOT_CLOSED.
     */
    StageLock lock(String rid, Stage stage, AuthenticatedMember actor, Instant now);

    /**
     * 전형 확정을 해제하고 사유를 이력에 남긴다. 확정되지 않았으면 바꾸지 않는다.
     * 회차가 없으면 NOT_FOUND, 면접이 확정된 채로 서류를 해제하면 STAGE_CONFIRMED.
     */
    StageLock unlock(String rid, Stage stage, String reason, AuthenticatedMember actor, Instant now);
}
