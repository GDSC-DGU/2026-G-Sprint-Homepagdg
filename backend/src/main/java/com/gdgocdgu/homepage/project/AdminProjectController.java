package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 운영진 프로젝트 API. 권한: 운영진(ADMIN). */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/projects")
public class AdminProjectController {

    private final ProjectAdminService projectAdminService;

    public AdminProjectController(ProjectAdminService projectAdminService) {
        this.projectAdminService = projectAdminService;
    }

    /**
     * API-PRJ-003 관리자 프로젝트 목록. visibility는 ALL · PUBLIC · PRIVATE(대문자), 그 외 값은 공통 처리기가 400.
     * page · size 기본값과 범위 검사는 service가 한다.
     */
    @GetMapping
    public ApiResponse<ProjectPageResponse<AdminProjectSummaryResponse>> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) ProjectVisibility visibility,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ApiResponse.ok(projectAdminService.list(keyword, visibility, page, size));
    }

    /** API-PRJ-004 관리자 프로젝트 단건 조회 */
    @GetMapping("/{projectId}")
    public ApiResponse<AdminProjectDetailResponse> get(@PathVariable String projectId) {
        return ApiResponse.ok(projectAdminService.get(projectId));
    }
}
