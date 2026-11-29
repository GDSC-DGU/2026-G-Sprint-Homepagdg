package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class ProjectService {

    static final int DEFAULT_PAGE = 0;
    static final int DEFAULT_SIZE = 12;
    static final int MAX_SIZE = 50;

    /** 최신 등록순. createdAt이 같으면 ID 순으로 고정해 페이지 사이 순서가 바뀌지 않게 한다. createdAt이 없으면 맨 뒤. */
    private static final Comparator<Project> NEWEST_FIRST =
            Comparator.comparing(Project::createdAt, Comparator.nullsLast(Comparator.reverseOrder()))
                    .thenComparing(Project::projectId);

    private final ProjectRepository projectRepository;

    public ProjectService(ProjectRepository projectRepository) {
        this.projectRepository = projectRepository;
    }

    /**
     * API-PRJ-001. 공개 프로젝트를 keyword(제목 + 요약 부분 일치)로 거르고 최신 등록순으로 한 페이지를 준다.
     * page · size가 null이면 기본값. page < 0, size < 1, size > 50 이면 INVALID_PAGE_REQUEST.
     * 마지막 페이지를 넘는 page는 오류가 아니라 빈 content.
     */
    public ProjectPageResponse list(String keyword, Integer page, Integer size) {
        int p = page == null ? DEFAULT_PAGE : page;
        int s = size == null ? DEFAULT_SIZE : size;
        if (p < 0 || s < 1 || s > MAX_SIZE) {
            throw new ApiException(ProjectErrorCode.INVALID_PAGE_REQUEST);
        }

        List<Project> matched = projectRepository.findAllPublic().stream()
                .filter(Project::isVisibleToPublic)
                .filter(project -> project.matches(keyword))
                .sorted(NEWEST_FIRST)
                .toList();

        long from = (long) p * s; // page가 매우 커도 int 넘침이 없도록 long으로 계산
        List<ProjectSummaryResponse> content = matched.stream()
                .skip(from)
                .limit(s)
                .map(ProjectSummaryResponse::from)
                .toList();
        int total = matched.size();
        int totalPages = (total + s - 1) / s;
        return new ProjectPageResponse(content, p, s, total, totalPages);
    }

    /** API-PRJ-002. 없는 · 비공개 · 삭제된 프로젝트는 구분하지 않고 404(존재 여부를 드러내지 않음). */
    public ProjectDetailResponse get(String projectId) {
        return projectRepository.findById(projectId)
                .filter(Project::isVisibleToPublic)
                .map(ProjectDetailResponse::from)
                .orElseThrow(() -> new ApiException(CommonErrorCode.NOT_FOUND, "프로젝트를 찾을 수 없습니다."));
    }
}
