package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.util.List;
import org.springframework.stereotype.Service;

/** 공개 프로젝트 조회 (API-PRJ-001 · 002). */
@Service
public class ProjectService {

    static final int DEFAULT_SIZE = 12;
    static final int MAX_SIZE = 50;

    private final ProjectRepository projectRepository;

    public ProjectService(ProjectRepository projectRepository) {
        this.projectRepository = projectRepository;
    }

    /**
     * API-PRJ-001. 공개 프로젝트를 keyword(제목 + 요약 부분 일치)로 거르고 최신 등록순으로 한 페이지를 준다.
     * page 기본 0, size 기본 12 · 최대 50. 범위 밖이면 INVALID_PAGE_REQUEST.
     */
    public ProjectPageResponse<ProjectSummaryResponse> list(String keyword, Integer page, Integer size) {
        ProjectPageRequest pageRequest = ProjectPageRequest.of(page, size, DEFAULT_SIZE, MAX_SIZE);

        List<Project> matched = projectRepository.findAllPublic().stream()
                .filter(Project::isVisibleToPublic)
                .filter(project -> project.matches(keyword))
                .sorted(Project.NEWEST_FIRST)
                .toList();
        return pageRequest.apply(matched, ProjectSummaryResponse::from);
    }

    /** API-PRJ-002. 없는 · 비공개 · 삭제된 프로젝트는 구분하지 않고 404(존재 여부를 드러내지 않음). */
    public ProjectDetailResponse get(String projectId) {
        return projectRepository.findById(projectId)
                .filter(Project::isVisibleToPublic)
                .map(ProjectDetailResponse::from)
                .orElseThrow(() -> new ApiException(CommonErrorCode.NOT_FOUND, "프로젝트를 찾을 수 없습니다."));
    }
}
