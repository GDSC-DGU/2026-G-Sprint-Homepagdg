package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 운영진 심사 API. 권한: 운영진(ADMIN). */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin")
public class AdminReviewController {

    private final ApplicantReviewService reviewService;

    public AdminReviewController(ApplicantReviewService reviewService) {
        this.reviewService = reviewService;
    }

    /** API-RCT-018 검토 메모 · 운영진 점수 */
    @PatchMapping("/applications/{aid}/review")
    public ApiResponse<ReviewResponse> saveReview(@PathVariable String aid, @RequestBody ReviewRequest request,
            AuthenticatedMember member) {
        return ApiResponse.ok(reviewService.saveReview(aid, request, member));
    }

    /** API-RCT-019 전형 결과 일괄 변경 */
    @PatchMapping("/recruitments/{rid}/results")
    public ApiResponse<ResultChangeResponse> changeResults(@PathVariable String rid,
            @RequestBody ResultChangeRequest request, AuthenticatedMember member) {
        return ApiResponse.ok(reviewService.changeResults(rid, request, member));
    }

    /** API-RCT-020 전형 확정 · 해제 */
    @PutMapping("/recruitments/{rid}/stages/{stage}/lock")
    public ApiResponse<StageLockResponse> setLock(@PathVariable String rid, @PathVariable Stage stage,
            @RequestBody StageLockRequest request, AuthenticatedMember member) {
        return ApiResponse.ok(reviewService.setLock(rid, stage, request, member));
    }
}
