package com.gdgocdgu.homepage.recruit.applicant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** 목록의 거르기 · 정렬 · 페이지 · 요약 규칙 (API-RCT-015). */
class ApplicantServiceTest {

    static final StageLock LOCKED = new StageLock(true, "2027-03-07T18:00:00+09:00", "김운영");

    @Test
    void 기본은_서류_전형_최신_제출순_10건이다() {
        List<ApplicantSummary> applicants = IntStream.rangeClosed(1, 12)
                .mapToObj(i -> applicant("a_" + i, "지원자" + i, i, null, StageResult.PENDING, StageResult.PENDING))
                .toList();

        ApplicantListResponse first = list(applicants, query(null, null, null, null, null));

        assertThat(aids(first)).hasSize(10).startsWith("a_12", "a_11").endsWith("a_3");
        assertThat(first.pagination().totalCount()).isEqualTo(12);
        assertThat(first.pagination().totalPages()).isEqualTo(2);
        assertThat(first.applications().getFirst().stage()).isEqualTo(Stage.DOCUMENT);

        ApplicantListResponse second = list(applicants,
                ApplicantListQuery.of(null, null, null, null, null, null, null, 2, null));
        assertThat(aids(second)).containsExactly("a_2", "a_1");
    }

    @Test
    void 면접_전형은_서류_합격자만_면접_결과와_확정_상태로_보여준다() {
        List<ApplicantSummary> applicants = List.of(
                applicant("a_1", "가", 1, null, StageResult.PASS, StageResult.FAIL),
                applicant("a_2", "나", 2, null, StageResult.PASS, StageResult.PENDING),
                applicant("a_3", "다", 3, null, StageResult.FAIL, StageResult.PENDING));

        ApplicantListResponse interview = list(applicants, query(Stage.INTERVIEW, null, null, null, null));
        assertThat(aids(interview)).containsExactly("a_2", "a_1");
        assertThat(interview.applications().get(1).result()).isEqualTo(StageResult.FAIL);
        assertThat(interview.summary()).isEqualTo(new ApplicantListResponse.Summary(2, 0, 1, 1));
        assertThat(interview.lock()).isEqualTo(StageLock.UNLOCKED);

        ApplicantListResponse document = list(applicants, query(Stage.DOCUMENT, null, null, null, null));
        assertThat(document.summary()).isEqualTo(new ApplicantListResponse.Summary(3, 2, 1, 0));
        assertThat(document.lock()).isEqualTo(LOCKED);
    }

    @Test
    void 걸러도_요약은_전형_전체를_센다() {
        List<ApplicantSummary> applicants = List.of(
                applicant("a_1", "가", 1, null, StageResult.PASS, StageResult.PENDING),
                applicant("a_2", "나", 2, null, StageResult.PENDING, StageResult.PENDING));

        ApplicantListResponse response = list(applicants, query(null, StageResult.PASS, null, null, null));

        assertThat(aids(response)).containsExactly("a_1");
        assertThat(response.pagination().totalCount()).isEqualTo(1);
        assertThat(response.summary()).isEqualTo(new ApplicantListResponse.Summary(2, 1, 0, 1));
    }

    @ParameterizedTest
    @CsvSource({"홍길,1", "컴퓨터ai,1", "HONG@,1", "없음,0", "2023123456,0"})
    void 이름_학과_이메일을_대소문자_없이_부분_검색하고_학번은_찾지_않는다(String keyword, int expected) {
        List<ApplicantSummary> applicants = List.of(
                applicant("a_1", "홍길동", 1, null, StageResult.PENDING, StageResult.PENDING));

        assertThat(list(applicants, query(null, null, " " + keyword + " ", null, null)).applications())
                .hasSize(expected);
    }

    @Test
    void 트랙과_채점_상태로_거른다() {
        List<ApplicantSummary> applicants = List.of(
                applicant("a_1", "가", 1, 50.0, StageResult.PENDING, StageResult.PENDING),
                applicant("a_2", "나", 2, null, StageResult.PENDING, StageResult.PENDING));

        assertThat(aids(list(applicants,
                ApplicantListQuery.of(null, "BE", null, "DONE", "", null, null, null, null)))).containsExactly("a_1");
        assertThat(aids(list(applicants,
                ApplicantListQuery.of(null, "FE", null, null, null, null, null, null, null)))).isEmpty();
    }

    @Test
    void 점수가_없는_지원서는_정렬_방향과_상관없이_맨_뒤다() {
        List<ApplicantSummary> applicants = List.of(
                applicant("a_1", "가", 1, null, StageResult.PENDING, StageResult.PENDING),
                applicant("a_2", "나", 2, 40.0, StageResult.PENDING, StageResult.PENDING),
                applicant("a_3", "다", 3, 80.0, StageResult.PENDING, StageResult.PENDING),
                applicant("a_4", "라", 4, 40.0, StageResult.PENDING, StageResult.PENDING));

        assertThat(aids(list(applicants, query(null, null, null, "aiScore", null))))
                .containsExactly("a_3", "a_4", "a_2", "a_1");
        assertThat(aids(list(applicants, query(null, null, null, "aiScore", "asc"))))
                .containsExactly("a_4", "a_2", "a_3", "a_1");
    }

    @Test
    void 이름은_기본이_가나다순이다() {
        List<ApplicantSummary> applicants = List.of(
                applicant("a_1", "하", 1, null, StageResult.PENDING, StageResult.PENDING),
                applicant("a_2", "가", 2, null, StageResult.PENDING, StageResult.PENDING));

        assertThat(aids(list(applicants, query(null, null, null, "name", null)))).containsExactly("a_2", "a_1");
        assertThat(aids(list(applicants, query(null, null, null, "name", "desc")))).containsExactly("a_1", "a_2");
    }

    @Test
    void 잘못된_조건은_400이다() {
        assertInvalid(() -> query(null, null, null, "cohort", null));
        assertInvalid(() -> query(null, null, null, null, "up"));
        assertInvalid(() -> ApplicantListQuery.of(null, null, null, "SKIPPED", null, null, null, null, null));
        assertInvalid(() -> ApplicantListQuery.of(null, null, null, null, null, null, null, 0, null));
        assertInvalid(() -> ApplicantListQuery.of(null, null, null, null, null, null, null, null, 101));
    }

    @ParameterizedTest
    @CsvSource({"2023123456,2023****56", "1234567,1234*67", "123456,******"})
    void 학번은_앞_4자리와_뒤_2자리만_보여준다(String studentId, String masked) {
        assertThat(ApplicantListResponse.Row.maskStudentId(studentId)).isEqualTo(masked);
    }

    private static void assertInvalid(org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.VALIDATION_FAILED));
    }

    private static ApplicantListQuery query(Stage stage, StageResult result, String keyword, String sort,
            String order) {
        return ApplicantListQuery.of(stage, null, result, null, keyword, sort, order, null, null);
    }

    private static List<String> aids(ApplicantListResponse response) {
        return response.applications().stream().map(ApplicantListResponse.Row::aid).toList();
    }

    private static ApplicantListResponse list(List<ApplicantSummary> applicants, ApplicantListQuery query) {
        ApplicantRepository repository = new ApplicantRepository() {
            @Override
            public Optional<Map<Stage, StageLock>> findLocks(String rid) {
                return Optional.of(Map.of(Stage.DOCUMENT, LOCKED, Stage.INTERVIEW, StageLock.UNLOCKED));
            }

            @Override
            public List<ApplicantSummary> findActive(String rid) {
                return applicants;
            }

            @Override
            public Optional<ApplicationRecord> find(String aid) {
                throw new UnsupportedOperationException();
            }
        };
        return new ApplicantService(repository, (rid, version) -> Optional.empty()).list("rct_5", query);
    }

    private static ApplicantSummary applicant(String aid, String name, int minute, Double score,
            StageResult document, StageResult interview) {
        return new ApplicantSummary(aid, name, "2023123456", "컴퓨터AI학부", "hong@dgu.ac.kr", "BE",
                Instant.parse("2027-02-25T05:00:00Z").plusSeconds(60L * minute), score == null ? "PENDING" : "DONE",
                score, Map.of(Stage.DOCUMENT, new StageState(document, false, "NOT_SENT"),
                        Stage.INTERVIEW, new StageState(interview, false, "NOT_SENT")), null, false);
    }
}
