package com.gdgocdgu.homepage.recruit.applicant;

import java.util.List;

/** API-RCT-019 요청 본문. 값 검사는 {@link ApplicantReviewService}가 한다. */
public record ResultChangeRequest(String stage, List<Change> changes) {

    public record Change(String aid, String result) {
    }
}
