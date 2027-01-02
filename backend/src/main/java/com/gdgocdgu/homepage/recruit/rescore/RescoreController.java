package com.gdgocdgu.homepage.recruit.rescore;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 관리자 재채점 API. 권한: 운영진. */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/applications")
public class RescoreController {

    private final RescoreService rescoreService;

    public RescoreController(RescoreService rescoreService) {
        this.rescoreService = rescoreService;
    }

    /** API-RCT-014 재채점 요청 */
    @PostMapping("/{aid}/rescore")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ApiResponse<RescoreResponse> rescore(@PathVariable String aid, AuthenticatedMember member) {
        return ApiResponse.ok(rescoreService.rescore(aid, member));
    }
}
