package com.gdgocdgu.homepage.recruit.criteria;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 관리자 평가 기준 API. 권한: 운영진. */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/recruitments")
public class CriteriaController {

    private final CriteriaService criteriaService;

    public CriteriaController(CriteriaService criteriaService) {
        this.criteriaService = criteriaService;
    }

    /** API-RCT-012 평가 기준 조회 */
    @GetMapping("/{rid}/criteria")
    public ApiResponse<CriteriaResponse> get(@PathVariable String rid) {
        return ApiResponse.ok(criteriaService.get(rid));
    }

    /** API-RCT-013 평가 기준 저장 (가중치 합 100, 버전 관리) */
    @PutMapping("/{rid}/criteria")
    public ApiResponse<CriteriaSaveResponse> save(
            @PathVariable String rid,
            @RequestBody CriteriaRequest request,
            AuthenticatedMember member) {
        return ApiResponse.ok(criteriaService.save(rid, request, member.userId()));
    }
}
