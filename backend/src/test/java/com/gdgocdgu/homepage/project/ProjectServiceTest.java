package com.gdgocdgu.homepage.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** DB 없이 PRJ-001 목록 규칙(노출 대상 · 검색 · 정렬 · 페이지)만 확인한다. 데이터는 모두 가짜 값. */
class ProjectServiceTest {

    static Project project(String id, String title, String summary, String createdAt) {
        return new Project(id, title, summary, "설명", "4", List.of("테스트 회원"),
                List.of(new Project.Link("GitHub", "https://github.com/example/repo")),
                true, false, createdAt == null ? null : Instant.parse(createdAt), null, null, null);
    }

    static Project hidden(String id, boolean isPublic, boolean deleted) {
        return new Project(id, "숨김", "숨김", "설명", "4", List.of(), List.of(),
                isPublic, deleted, Instant.parse("2027-01-01T00:00:00Z"), null, null, null);
    }

    static ProjectService serviceWith(Project... projects) {
        return new ProjectService(InMemoryProjectRepository.of(projects));
    }

    static List<String> ids(ProjectPageResponse<ProjectSummaryResponse> response) {
        return response.content().stream().map(ProjectSummaryResponse::projectId).toList();
    }

    @Test
    void 공개되고_삭제되지_않은_프로젝트만_보인다() {
        ProjectService service = serviceWith(
                project("prj_a", "보임", "요약", "2026-10-01T00:00:00Z"),
                hidden("prj_private", false, false),
                hidden("prj_deleted", true, true));

        ProjectPageResponse<ProjectSummaryResponse> response = service.list(null, null, null);

        assertThat(ids(response)).containsExactly("prj_a");
        assertThat(response.totalElements()).isEqualTo(1);
    }

    @Test
    void 최신_등록순이고_같은_시각이면_ID_순이며_시각이_없으면_맨_뒤다() {
        ProjectService service = serviceWith(
                project("prj_old", "옛날", "요약", "2026-01-01T00:00:00Z"),
                project("prj_none", "시각 없음", "요약", null),
                project("prj_b", "같은 시각 B", "요약", "2026-10-01T00:00:00Z"),
                project("prj_a", "같은 시각 A", "요약", "2026-10-01T00:00:00Z"));

        ProjectPageResponse<ProjectSummaryResponse> response = service.list(null, null, null);

        assertThat(ids(response)).containsExactly("prj_a", "prj_b", "prj_old", "prj_none");
    }

    @Test
    void keyword는_제목이나_요약에서_대소문자없이_부분_일치하고_앞뒤_공백은_무시한다() {
        ProjectService service = serviceWith(
                project("prj_title", "동국 식단 알리미", "학식 메뉴", "2026-10-03T00:00:00Z"),
                project("prj_summary", "Meal Bot", "매일 식단을 알려줌", "2026-10-02T00:00:00Z"),
                project("prj_other", "스터디 매칭", "스터디 모집", "2026-10-01T00:00:00Z"));

        assertThat(ids(service.list(" 식단 ", null, null))).containsExactly("prj_title", "prj_summary");
        assertThat(ids(service.list("meal", null, null))).containsExactly("prj_summary");
        assertThat(ids(service.list("", null, null))).hasSize(3);
    }

    @Test
    void 검색_결과가_없으면_빈_목록과_0을_준다() {
        ProjectService service = serviceWith(project("prj_a", "식단", "요약", "2026-10-01T00:00:00Z"));

        ProjectPageResponse<ProjectSummaryResponse> response = service.list("없는검색어", null, null);

        assertThat(response.content()).isEmpty();
        assertThat(response.totalElements()).isZero();
        assertThat(response.totalPages()).isZero();
        assertThat(response.page()).isZero();
        assertThat(response.size()).isEqualTo(12);
    }

    @Test
    void 기본값은_page_0_size_12이고_페이지를_나눠서_준다() {
        Project[] projects = IntStream.rangeClosed(1, 13)
                .mapToObj(i -> project("prj_%02d".formatted(i), "프로젝트 " + i, "요약",
                        "2026-10-%02dT00:00:00Z".formatted(i)))
                .toArray(Project[]::new);
        ProjectService service = serviceWith(projects);

        ProjectPageResponse<ProjectSummaryResponse> first = service.list(null, null, null);
        ProjectPageResponse<ProjectSummaryResponse> second = service.list(null, 1, null);
        ProjectPageResponse<ProjectSummaryResponse> beyond = service.list(null, 5, null);

        assertThat(first.content()).hasSize(12);
        assertThat(first.content().getFirst().projectId()).isEqualTo("prj_13");
        assertThat(first.totalElements()).isEqualTo(13);
        assertThat(first.totalPages()).isEqualTo(2);
        assertThat(ids(second)).containsExactly("prj_01");
        assertThat(beyond.content()).isEmpty();
        assertThat(beyond.totalPages()).isEqualTo(2);
    }

    @Test
    void 목록_항목의_thumbnailUrl은_null이다() {
        ProjectService service = serviceWith(project("prj_a", "식단", "요약", "2026-10-01T00:00:00Z"));

        ProjectSummaryResponse item = service.list(null, null, null).content().getFirst();

        assertThat(item.thumbnailUrl()).isNull();
        assertThat(item.cohort()).isEqualTo("4");
    }

    @Test
    void size_50과_매우_큰_page는_허용한다() {
        ProjectService service = serviceWith(project("prj_a", "식단", "요약", "2026-10-01T00:00:00Z"));

        assertThat(service.list(null, 0, 50).size()).isEqualTo(50);
        assertThat(service.list(null, Integer.MAX_VALUE, 50).content()).isEmpty();
    }

    @Test
    void 상세는_공개_프로젝트의_모든_필드를_주고_이미지는_아직_비어_있다() {
        ProjectService service = serviceWith(project("prj_a", "식단", "요약", "2026-10-01T00:00:00Z"));

        ProjectDetailResponse detail = service.get("prj_a");

        assertThat(detail.projectId()).isEqualTo("prj_a");
        assertThat(detail.description()).isEqualTo("설명");
        assertThat(detail.cohort()).isEqualTo("4");
        assertThat(detail.members()).containsExactly("테스트 회원");
        assertThat(detail.links()).containsExactly(
                new ProjectDetailResponse.LinkResponse("GitHub", "https://github.com/example/repo"));
        assertThat(detail.thumbnailUrl()).isNull();
        assertThat(detail.images()).isEmpty();
    }

    @Test
    void 없는_비공개_삭제된_프로젝트_상세는_모두_404_NOT_FOUND다() {
        ProjectService service = serviceWith(
                hidden("prj_private", false, false),
                hidden("prj_deleted", true, true));

        for (String id : List.of("prj_missing", "prj_private", "prj_deleted")) {
            assertThatThrownBy(() -> service.get(id))
                    .isInstanceOf(ApiException.class)
                    .hasMessage("프로젝트를 찾을 수 없습니다.")
                    .extracting(e -> ((ApiException) e).getErrorCode())
                    .isEqualTo(CommonErrorCode.NOT_FOUND);
        }
    }

    @Test
    void 범위_밖_page_size는_INVALID_PAGE_REQUEST다() {
        ProjectService service = serviceWith();

        for (int[] bad : new int[][] {{-1, 12}, {0, 0}, {0, -1}, {0, 51}}) {
            assertThatThrownBy(() -> service.list(null, bad[0], bad[1]))
                    .isInstanceOf(ApiException.class)
                    .extracting(e -> ((ApiException) e).getErrorCode())
                    .isEqualTo(ProjectErrorCode.INVALID_PAGE_REQUEST);
        }
    }
}
