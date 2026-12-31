package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 합격자 회원 등록 API. 권한: 운영진(ADMIN). */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/recruitments/{rid}/members")
public class AdminMemberRegistrationController {

    private final MemberRegistrationService registrationService;

    public AdminMemberRegistrationController(MemberRegistrationService registrationService) {
        this.registrationService = registrationService;
    }

    /** API-RCT-027 최종 합격자 회원 등록. 일부가 실패해도 200이며 결과는 items에 담는다. */
    @PostMapping
    public ApiResponse<MemberRegistrationResponse> register(@PathVariable String rid,
            @RequestBody MemberRegistrationRequest request, AuthenticatedMember member) {
        return ApiResponse.ok(registrationService.register(rid, request, member));
    }
}
