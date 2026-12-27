package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 공개 프로젝트 API. 권한: 공개(로그인 불필요). */
@RestController
@RequestMapping("/api/v1/projects")
public class ProjectController {

    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    /** API-PRJ-001 프로젝트 목록 · 검색. page · size 기본값과 범위 검사는 service가 한다. */
    @GetMapping
    public ApiResponse<ProjectPageResponse<ProjectSummaryResponse>> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ApiResponse.ok(projectService.list(keyword, page, size));
    }

    /** API-PRJ-002 프로젝트 상세 조회 */
    @GetMapping("/{projectId}")
    public ApiResponse<ProjectDetailResponse> get(@PathVariable String projectId) {
        return ApiResponse.ok(projectService.get(projectId));
    }
}
