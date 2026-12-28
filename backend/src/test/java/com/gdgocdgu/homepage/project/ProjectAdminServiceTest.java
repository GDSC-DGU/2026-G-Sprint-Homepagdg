package com.gdgocdgu.homepage.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** DB 없이 PRJ-003 · 004 관리자 조회 규칙만 확인한다. 데이터는 모두 가짜 값. */
class ProjectAdminServiceTest {

    static Project project(String id, String title, boolean isPublic, boolean deleted, String createdAt) {
        return new Project(id, title, "요약", "설명", "4", List.of("테스트 회원"),
                List.of(new Project.Link("GitHub", "https://github.com/example/repo")),
                isPublic, deleted, Instant.parse(createdAt),
                "usr_admin01", Instant.parse("2026-11-03T01:20:00Z"), "usr_admin02");
    }

    static ProjectAdminService serviceWith(Project... projects) {
        return new ProjectAdminService(InMemoryProjectRepository.of(projects));
    }

    static List<String> ids(ProjectPageResponse<AdminProjectSummaryResponse> response) {
        return response.content().stream().map(AdminProjectSummaryResponse::projectId).toList();
    }

    @Test
    void 기본은_ALL이라_공개_비공개가_모두_보이고_삭제된_것은_빠진다() {
        ProjectAdminService service = serviceWith(
                project("prj_public", "공개", true, false, "2026-10-01T00:00:00Z"),
                project("prj_private", "비공개", false, false, "2026-10-02T00:00:00Z"),
                project("prj_deleted", "삭제", true, true, "2026-10-03T00:00:00Z"));

        assertThat(ids(service.list(null, null, null, null))).containsExactly("prj_private", "prj_public");
        assertThat(ids(service.list(null, ProjectVisibility.ALL, null, null))).containsExactly("prj_private", "prj_public");
    }

    @Test
    void visibility_PUBLIC_PRIVATE로_거른다() {
        ProjectAdminService service = serviceWith(
                project("prj_public", "공개", true, false, "2026-10-01T00:00:00Z"),
                project("prj_private", "비공개", false, false, "2026-10-02T00:00:00Z"));

        assertThat(ids(service.list(null, ProjectVisibility.PUBLIC, null, null))).containsExactly("prj_public");
        assertThat(ids(service.list(null, ProjectVisibility.PRIVATE, null, null))).containsExactly("prj_private");
    }

    @Test
    void keyword와_visibility를_함께_적용한다() {
        ProjectAdminService service = serviceWith(
                project("prj_a", "동국 식단 알리미", true, false, "2026-10-01T00:00:00Z"),
                project("prj_b", "비공개 식단 실험", false, false, "2026-10-02T00:00:00Z"),
                project("prj_c", "스터디 매칭", false, false, "2026-10-03T00:00:00Z"));

        assertThat(ids(service.list("식단", ProjectVisibility.PRIVATE, null, null))).containsExactly("prj_b");
    }

    @Test
    void 기본_size는_20이고_최대_100이며_범위_밖은_INVALID_PAGE_REQUEST다() {
        Project[] projects = IntStream.rangeClosed(1, 21)
                .mapToObj(i -> project("prj_%02d".formatted(i), "프로젝트", true, false,
                        "2026-10-%02dT00:00:00Z".formatted(i)))
                .toArray(Project[]::new);
        ProjectAdminService service = serviceWith(projects);

        ProjectPageResponse<AdminProjectSummaryResponse> first = service.list(null, null, null, null);
        assertThat(first.size()).isEqualTo(20);
        assertThat(first.content()).hasSize(20);
        assertThat(first.content().getFirst().projectId()).isEqualTo("prj_21");
        assertThat(first.totalPages()).isEqualTo(2);
        assertThat(service.list(null, null, 0, 100).content()).hasSize(21);

        for (int[] bad : new int[][] {{-1, 20}, {0, 0}, {0, 101}}) {
            assertThatThrownBy(() -> service.list(null, null, bad[0], bad[1]))
                    .isInstanceOf(ApiException.class)
                    .extracting(e -> ((ApiException) e).getErrorCode())
                    .isEqualTo(ProjectErrorCode.INVALID_PAGE_REQUEST);
        }
    }

    @Test
    void 목록_항목은_공개여부와_KST_시각과_수정자를_준다() {
        ProjectAdminService service = serviceWith(
                project("prj_a", "식단", false, false, "2026-11-01T12:00:00Z"));

        AdminProjectSummaryResponse item = service.list(null, null, null, null).content().getFirst();

        assertThat(item.isPublic()).isFalse();
        assertThat(item.summary()).isEqualTo("요약");
        assertThat(item.thumbnailUrl()).isNull();
        assertThat(item.createdAt()).isEqualTo("2026-11-01T21:00:00+09:00");
        assertThat(item.updatedAt()).isEqualTo("2026-11-03T10:20:00+09:00");
        assertThat(item.updatedBy()).isEqualTo("usr_admin02");
    }

    @Test
    void 단건은_비공개도_전체_필드를_주고_이미지는_아직_비어_있다() {
        ProjectAdminService service = serviceWith(
                project("prj_private", "비공개", false, false, "2026-11-01T12:00:00Z"));

        AdminProjectDetailResponse detail = service.get("prj_private");

        assertThat(detail.isPublic()).isFalse();
        assertThat(detail.description()).isEqualTo("설명");
        assertThat(detail.members()).containsExactly("테스트 회원");
        assertThat(detail.links()).hasSize(1);
        assertThat(detail.thumbnail()).isNull();
        assertThat(detail.images()).isEmpty();
        assertThat(detail.createdAt()).isEqualTo("2026-11-01T21:00:00+09:00");
        assertThat(detail.createdBy()).isEqualTo("usr_admin01");
        assertThat(detail.updatedBy()).isEqualTo("usr_admin02");
    }

    @Test
    void 수정_기록이_없는_문서는_시각과_수정자가_null이다() {
        ProjectAdminService service = serviceWith(new Project("prj_old", "옛 데이터", "요약", "설명", "4",
                List.of(), List.of(), true, false, null, null, null, null));

        AdminProjectDetailResponse detail = service.get("prj_old");

        assertThat(detail.createdAt()).isNull();
        assertThat(detail.createdBy()).isNull();
        assertThat(detail.updatedAt()).isNull();
        assertThat(detail.updatedBy()).isNull();
    }

    @Test
    void 없거나_삭제된_프로젝트_단건은_404_NOT_FOUND다() {
        ProjectAdminService service = serviceWith(
                project("prj_deleted", "삭제", true, true, "2026-10-01T00:00:00Z"));

        for (String id : List.of("prj_missing", "prj_deleted")) {
            assertThatThrownBy(() -> service.get(id))
                    .isInstanceOf(ApiException.class)
                    .hasMessage("프로젝트를 찾을 수 없습니다.")
                    .extracting(e -> ((ApiException) e).getErrorCode())
                    .isEqualTo(CommonErrorCode.NOT_FOUND);
        }
    }
}
