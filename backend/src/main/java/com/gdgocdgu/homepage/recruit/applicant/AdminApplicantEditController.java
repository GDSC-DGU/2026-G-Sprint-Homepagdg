package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 지원서 한 건을 고치는 운영진 API. 권한: 운영진(ADMIN). */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/applications/{aid}")
public class AdminApplicantEditController {

    private final ApplicantEditService editService;

    public AdminApplicantEditController(ApplicantEditService editService) {
        this.editService = editService;
    }

    /** API-RCT-021 면접 일정 지정 · 변경 */
    @PutMapping("/interview")
    public ApiResponse<InterviewResponse> saveInterview(@PathVariable String aid,
            @RequestBody InterviewRequest request, AuthenticatedMember member) {
        return ApiResponse.ok(editService.saveInterview(aid, request, member));
    }

    /** API-RCT-032 지원자 이메일 수정. 응답에 이메일이 있어 no-store로 준다. */
    @PatchMapping("/applicant-email")
    public ResponseEntity<ApiResponse<ApplicantEmailResponse>> changeEmail(@PathVariable String aid,
            @RequestBody ApplicantEmailRequest request, AuthenticatedMember member) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok(editService.changeEmail(aid, request, member)));
    }

    /** API-RCT-033 지원서 삭제 */
    @DeleteMapping
    public ApiResponse<Void> delete(@PathVariable String aid, @RequestBody ApplicationDeleteRequest request,
            AuthenticatedMember member) {
        editService.delete(aid, request, member);
        return ApiResponse.ok(null);
    }
}
