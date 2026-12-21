package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 운영진 지원폼 API. 권한: 운영진(ADMIN). */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/recruitments/{rid}/form")
public class AdminFormController {

    private final FormAdminService formAdminService;

    public AdminFormController(FormAdminService formAdminService) {
        this.formAdminService = formAdminService;
    }

    /** API-RCT-009 지원폼 조회 (관리자) */
    @GetMapping
    public ApiResponse<FormAdminResponse> get(@PathVariable String rid,
            @RequestParam(required = false) Integer version) {
        return ApiResponse.ok(formAdminService.get(rid, version));
    }

    /** API-RCT-010 지원폼 초안 저장 */
    @PutMapping
    public ApiResponse<FormDraftResponse> save(@PathVariable String rid, @RequestBody FormDraftRequest request,
            AuthenticatedMember member) {
        return ApiResponse.ok(formAdminService.saveDraft(rid, request, member));
    }

    /** API-RCT-011 지원폼 게시 */
    @PostMapping("/publish")
    public ApiResponse<FormPublishResponse> publish(@PathVariable String rid, @RequestBody FormPublishRequest request,
            AuthenticatedMember member) {
        return ApiResponse.ok(formAdminService.publish(rid, request, member.userId()));
    }
}
