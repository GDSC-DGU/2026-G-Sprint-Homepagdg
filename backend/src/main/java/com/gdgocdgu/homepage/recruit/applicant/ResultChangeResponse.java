package com.gdgocdgu.homepage.recruit.applicant;

import java.util.List;

/** API-RCT-019 응답. updated에는 이미 같은 결과라 바뀐 것이 없는 지원서도 들어간다. */
public record ResultChangeResponse(List<String> updated, List<Skipped> skipped,
        ApplicantListResponse.Summary summary) {

    public record Skipped(String aid, SkipReason reason) {
    }

    public enum SkipReason {
        /** 이미 결과 메일을 보냈거나 회원으로 등록해 고정됐다. */
        RESULT_FIXED,
        /** 서류 합격자가 아니라 면접 결과를 정할 수 없다. */
        NOT_ELIGIBLE,
        /** 이 회차에 없거나 삭제됐다. */
        NOT_FOUND
    }
}
