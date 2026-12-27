package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.util.List;
import org.springframework.stereotype.Service;

/** 운영진 프로젝트 조회 (API-PRJ-003 · 004). 권한 검사는 컨트롤러의 {@code @AdminOnly}가 한다. */
@Service
public class ProjectAdminService {

    static final int DEFAULT_SIZE = 20;
    static final int MAX_SIZE = 100;

    private final ProjectRepository projectRepository;

    public ProjectAdminService(ProjectRepository projectRepository) {
        this.projectRepository = projectRepository;
    }

    /**
     * API-PRJ-003. 삭제되지 않은 프로젝트(공개 · 비공개)를 visibility · keyword(제목 + 요약)로 거르고
     * 최신 등록순으로 한 페이지를 준다. visibility null이면 ALL. page 기본 0, size 기본 20 · 최대 100.
     */
    public ProjectPageResponse<AdminProjectSummaryResponse> list(
            String keyword, ProjectVisibility visibility, Integer page, Integer size) {
        ProjectPageRequest pageRequest = ProjectPageRequest.of(page, size, DEFAULT_SIZE, MAX_SIZE);
        ProjectVisibility filter = visibility == null ? ProjectVisibility.ALL : visibility;

        List<Project> matched = projectRepository.findAllNotDeleted().stream()
                .filter(project -> !project.deleted())
                .filter(filter::matches)
                .filter(project -> project.matches(keyword))
                .sorted(Project.NEWEST_FIRST)
                .toList();
        return pageRequest.apply(matched, AdminProjectSummaryResponse::from);
    }

    /** API-PRJ-004. 비공개도 조회한다. 없거나 삭제된 프로젝트는 404(soft delete, 복구 없음). */
    public AdminProjectDetailResponse get(String projectId) {
        return projectRepository.findById(projectId)
                .filter(project -> !project.deleted())
                .map(AdminProjectDetailResponse::from)
                .orElseThrow(() -> new ApiException(CommonErrorCode.NOT_FOUND, "프로젝트를 찾을 수 없습니다."));
    }
}
